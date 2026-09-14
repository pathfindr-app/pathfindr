"""Assemble existing Blender renders; no generated/editing AI imagery."""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import json
root=Path(__file__).resolve().parents[2]/'assets/landmarks/washington-dc'
a=json.loads((root/'manifest.json').read_text())['assets']
w,h=2000,1060
out=Image.new('RGB',(w,h),'#121925');d=ImageDraw.Draw(out)
font='/System/Library/Fonts/Supplemental/Arial.ttf'
large=ImageFont.truetype(font,39);small=ImageFont.truetype(font,19);label=ImageFont.truetype(font,21)
d.text((38,25),'WASHINGTON, DC',font=large,fill='#ecdfca')
d.text((39,76),'PATHFINDR  /  LOW-POLY LANDMARK COLLECTION  /  10 PHOTO-REFERENCED MINIATURES',font=small,fill='#9cc8c2')
for i,item in enumerate(a):
 x=20+(i%5)*396;y=125+(i//5)*455
 im=Image.open(root/item['preview']).convert('RGB').resize((384,384),Image.Resampling.LANCZOS)
 out.paste(im,(x,y));d.text((x+6,y+389),item['name'],font=label,fill='#ecdfca')
 d.text((x+6,y+418),f"{item['triangles']:,} tris  /  GLB + Blender",font=small,fill='#9bb1bc')
out.save(root/'previews/contact-sheet.jpg',quality=94)
print(root/'previews/contact-sheet.jpg')
