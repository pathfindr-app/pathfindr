"""Assemble reviewed renders, asset notes, and portable city ZIPs."""
from pathlib import Path
import json,zipfile
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'assets/landmarks'
font='/System/Library/Fonts/Supplemental/Arial.ttf'
large=ImageFont.truetype(font,39);small=ImageFont.truetype(font,19);label=ImageFont.truetype(font,21)
notes={
'london':['Four clock faces, ribbed sandstone shaft, tiered slate spire and abbreviated Parliament wing.','Twin Gothic towers, true roadway passages, high walkways and blue suspension chains.','Open wheel, 32 simplified passenger capsules and A-frame supports.','Lead dome on a colonnaded drum, twin west towers and two-level portico.','Long symmetric palace facade, projecting pavilions, balcony and Victoria Memorial.','White Tower keep with four capped corner turrets inside a curtain wall.','Twin west towers, lancets, clocks, long nave and flying buttresses.','Tapering glass shards with uneven tips and horizontal floor lines.','Rounded tower silhouette with diagonal grid and spiral dark glass bands.','Columned classical entrance, triangular pediment and abbreviated Great Court canopy.'],
'paris':['Open four-legged iron silhouette, lower arches, latticework and two viewing platforms.','Grand open passage, broad masonry piers, relief panels and attic cornice.','Opaque mint pyramid with geometric framing and abbreviated palace courtyard.','Twin flat-topped towers, rose window, three portals, gallery and flying buttresses.','Central tall white dome, flanking domes, rear campanile and entrance arcade.','Gilded ribbed dome, lantern and columned church front.','Classical portico, pediment, colonnaded drum and slate dome.','Columned opera facade, gilded rooftop figures and mint auditorium dome.','Exposed structural grid, colored service pipes and diagonal escalator.','Red windmill, open lattice sails and named cabaret facade; an archival photograph informs the composition.'],
'rome':['Elliptical arena, true arcade openings, concentric seating and partially surviving upper wall.','Brick rotunda, shallow concrete dome with open oculus and columned portico.','Palazzo facade, central grotto sculpture and broad mint fountain basin.','Sweeping lower flight, divided central flights, twin church towers and obelisk; archival reference.','Cylindrical mausoleum, battlements, papal apartments, angel and short bridge approach.','Broad facade, dome, saints, obelisk and two open colonnade arms. This landmark is in Vatican City.','The Temple of Saturn represents the Roman Forum: surviving columns, entablature, podium and fallen masonry.','White stepped monument, curved colonnade, equestrian figure and abbreviated rooftop quadriga pavilions.','Fountain of the Four Rivers represents Piazza Navona: rock, four abstract figures, obelisk and basin.','Steep marble pyramid, sparse masonry courses and abbreviated adjoining Aurelian wall.']}
summary=[]
for city in ['london','paris','rome']:
 r=OUT/city;manifest=json.loads((r/'manifest.json').read_text());assets=manifest['assets']
 for i,a in enumerate(assets):a['referenceFeatures']=notes[city][i]
 (r/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False))
 source=json.loads((r/'references/sources.json').read_text())
 for i,a in enumerate(source):a['observedFeatures']=notes[city][i];a['use']='Visual modeling reference; photo pixels are not used in asset textures.'
 (r/'references/sources.json').write_text(json.dumps(source,indent=2,ensure_ascii=False))
 tris=sum(a['triangles'] for a in assets);mb=sum(a['bytes'] for a in assets)/1048576
 out=Image.new('RGB',(2000,1060),'#121925');d=ImageDraw.Draw(out)
 d.text((38,25),city.upper(),font=large,fill='#ecdfca')
 d.text((39,76),f'PATHFINDR  /  10 PHOTO-REFERENCED MINIATURES  /  {tris:,} TRIANGLES TOTAL',font=small,fill='#9cc8c2')
 for i,a in enumerate(assets):
  x=20+(i%5)*396;y=125+(i//5)*455;im=Image.open(r/a['preview']).convert('RGB').resize((384,384),Image.Resampling.LANCZOS);out.paste(im,(x,y))
  d.text((x+6,y+389),a['name'],font=label,fill='#ecdfca');d.text((x+6,y+418),f"{a['triangles']:,} tris  /  GLB + Blender",font=small,fill='#9bb1bc')
 out.save(r/'previews/contact-sheet.jpg',quality=94)
 text=f'''# {city.title()} — Pathfindr miniature landmarks

Ten original low-poly landmarks modeled in Blender from the real photographs in `references/`. The ivory, slate, mint, brass and dusty rose palette matches the Washington, DC collection. Textures are original, subtly mottled paint; no photographic pixels are applied to the models.

## Delivery

- `{city}.blend`: editable source, one named collection per landmark, with a separate studio. The library is arranged in two rows for browsing. Objects carry `asset_part` metadata for architecture versus environment.
- `models/<id>.glb`: standalone landmark without the display base, garden or decorative trees.
- `models/<id>-diorama.glb`: landscaped display variant.
- `textures/painted-palette.png`: original 320 × 64 paint atlas, embedded in every GLB and packed in the Blender file.
- `previews/contact-sheet.jpg`: complete collection; individual renders are alongside it.
- `references/sources.json` and `references/photo-board.jpg`: source URLs and actual reference images.
- `manifest.json`: names, dimensions, geometry counts, file sizes and reference features.
- `validation.json` and `roundtrip-validation.json`: structural checks and Blender reimport results.

## Mobile profile

The ten standalone models total **{tris:,} triangles** and **{mb:.2f} MiB** of GLB files. Each export contains one mesh, one material, UVs and an embedded texture. Materials are opaque; water and glass are represented with painted color, avoiding blended transparent layers. Counts in the contact sheet refer to the standalone models.

This is a plausible asset budget, not a measured phone performance result. Models are not yet connected to the live game. Device frame time must be measured with the map and effects running. There are no distance LODs or collision meshes in this pack.

## Coordinates and scope

GLB is Y-up, with the presentation front along +Z. Blender is Z-up, front -Y. Every exported origin is at local ground center. The display plinth extends below zero. Units are stylized miniature units, not meters; set geographic scale and heading during integration. Manifest dimensions describe the landscaped Blender version. Models are intentionally simplified, with abstract sculpture, reduced repeated details and abbreviated surroundings, rather than survey reconstructions.

'''
 if city=='rome':text+='St. Peter’s Basilica is in **Vatican City** and is labeled accordingly. The Roman Forum and Piazza Navona assets focus on the Temple of Saturn and Fountain of the Four Rivers respectively.\n\n'
 text+='## Included landmarks\n\n'+'\n'.join(f"- **{a['name']}** — {a['referenceFeatures']}" for a in assets)
 text+='''

## Rebuild

Copy the included `scripts/assets/` files to the repository’s scripts directory, keeping `assets/landmarks/` alongside `scripts/`. Run from the repository root:

```sh
BLENDER="/Users/bradleyarakaki/Documents/ChatGPT/Zoetrope/tools/Blender-5.2.1.app/Contents/MacOS/Blender"
"$BLENDER" --background --python scripts/assets/render_europe_pack.py -- --city '''+city+'''
```

The Blender generator needs no external Python packages. Packaging uses Pillow. Existing generated files for the selected city are replaced. Reference photos remain owned by their original creators; the source manifest links to their pages. They are included for modeling review, not as game textures or redistribution-ready game content.
'''
 (r/'README.md').write_text(text)
 for p in r.glob('*.blend1'):p.unlink()
 # Remove unused initial lead images (e.g. an Eiffel Tower logo) from the reference bundle.
 used={a['file'] for a in source}|{'sources.json','photo-board.jpg'}
 for p in (r/'references').iterdir():
  if p.is_file() and p.name not in used:p.unlink()
 zip_path=OUT/f'{city}-pack.zip'
 with zipfile.ZipFile(zip_path,'w',zipfile.ZIP_DEFLATED) as z:
  for p in r.rglob('*'):
   if p.is_file():z.write(p,p.relative_to(OUT))
  for name in ['build_europe_landmarks.py','render_europe_pack.py','refine_europe_asset.py']:
   p=ROOT/'scripts/assets'/name;z.write(p,'scripts/assets/'+name)
 summary.append({'city':city,'landmarks':10,'standaloneTriangles':tris,'standaloneGLBMiB':round(mb,2),'zipMiB':round(zip_path.stat().st_size/1048576,2)})
# A compact twelve-model preview; complete ten-model boards remain in each city pack.
out=Image.new('RGB',(1800,1630),'#121925');d=ImageDraw.Draw(out)
d.text((30,20),'LONDON / PARIS / ROME',font=large,fill='#ecdfca');d.text((32,74),'PATHFINDR  /  30 LANDMARKS  /  PAINTED MINIATURE COLLECTION',font=small,fill='#9cc8c2')
featured={'london':['big-ben','tower-bridge','london-eye','the-gherkin'],'paris':['eiffel-tower','louvre','notre-dame','moulin-rouge'],'rome':['colosseum','pantheon-rome','trevi-fountain','st-peters']}
for row,(city,ids) in enumerate(featured.items()):
 y=112+row*502;d.text((30,y),city.upper(),font=label,fill='#9cc8c2');aa=json.loads((OUT/city/'manifest.json').read_text())['assets']
 for col,slug in enumerate(ids):
  a=next(a for a in aa if a['id']==slug);x=20+col*445;im=Image.open(OUT/city/a['preview']).convert('RGB').resize((432,432),Image.Resampling.LANCZOS);out.paste(im,(x,y+33));d.text((x+5,y+470),a['name'],font=label,fill='#ecdfca')
out.save(OUT/'europe-preview.jpg',quality=94)
(OUT/'europe-summary.json').write_text(json.dumps(summary,indent=2));print(json.dumps(summary,indent=2))
