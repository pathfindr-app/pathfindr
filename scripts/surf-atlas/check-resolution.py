"""Compare the same PDF region before/after and verify final image density."""
from pathlib import Path
import json
import pymupdf as fitz
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'output/surf-atlas'
pdfmetrics.registerFont(TTFont('Atlas',str(ROOT/'prints/assets/fonts/EBGaramond.ttf')))
clip=fitz.Rect(610*1.44,675*1.44,1140*1.44,1370*1.44)
for name,path in [('before',OUT/'diagnostics/north-shore-before.pdf'),('after',ROOT/'output/pdf/oahu-north-shore-surf-atlas-24x36-proof.pdf')]:
 d=fitz.open(path);d[0].get_pixmap(matrix=fitz.Matrix(1.4,1.4),clip=clip,alpha=False).save(OUT/f'diagnostics/{name}-detail.png')
c=canvas.Canvas(str(OUT/'resolution-comparison.pdf'),pagesize=(1600,1250))
c.setFillColor(HexColor('#f4efdf'));c.rect(0,0,1600,1250,fill=1,stroke=0)
c.setFillColor(HexColor('#254a43'));c.setFont('Atlas',40);c.drawString(50,1185,'North Shore / Terrain resolution')
for i,(name,label) in enumerate([('before','BEFORE  /  150 m land sample'),('after','REBUILT  /  USGS 10 m land source')]):
 x=50+i*775;c.setFont('Atlas',20);c.drawString(x,1137,label)
 c.drawImage(str(OUT/f'diagnostics/{name}-detail.png'),x,155,725,951)
c.setFont('Atlas',17);c.drawString(50,91,'Same geographic extent. New elevation source, regenerated contours and 300 ppi relief export.')
c.setFont('Atlas',12);c.drawString(50,58,'PATHFINDR PRINTS  /  STUDIO PROOF  /  SEPTEMBER 2026');c.showPage();c.save()
d=fitz.open(OUT/'resolution-comparison.pdf');d[0].get_pixmap(alpha=False).save(OUT/'resolution-comparison.png')
results=[]
for path in (ROOT/'output/pdf').glob('*surf-atlas-24x36-proof.pdf'):
 doc=fitz.open(path);page=doc[0];assert len(doc)==1 and tuple(page.rect)==(0,0,1728,2592)
 outside=[]
 for b in page.get_text('dict')['blocks']:
  for line in b.get('lines',[]):
   for span in line['spans']:
    if not page.rect.contains(fitz.Rect(span['bbox'])):outside.append(span['text'])
 assert not outside,outside
 images=[]
 for image in page.get_image_info():
  bbox=fitz.Rect(image['bbox']);ppi_x=image['width']/(bbox.width/72);ppi_y=image['height']/(bbox.height/72)
  assert min(ppi_x,ppi_y)>=299.9,(ppi_x,ppi_y)
  images.append({'pixels':[image['width'],image['height']],'ppi':[round(ppi_x,2),round(ppi_y,2)]})
 results.append({'file':path.name,'page_inches':[24,36],'outside_text':outside,'raster_images':images})
(OUT/'qa.json').write_text(json.dumps(results,indent=2));print(json.dumps(results,indent=2))
