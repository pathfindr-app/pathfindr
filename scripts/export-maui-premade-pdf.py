from reportlab.pdfgen import canvas
from pathlib import Path
root=Path(__file__).resolve().parent.parent
img=root/'output/maui-premade-2026-10-05/maui-premade.png'
for name,page,x,y in [('maui-premade-8x10-2026-10-05.pdf',(576,720),0,0),('maui-premade-letter-actual-size-2026-10-05.pdf',(612,792),18,36)]:
 c=canvas.Canvas(str(root/'output/pdf'/name),pagesize=page)
 c.setTitle('Maui · Mauka to Makai · 8 × 10')
 c.setAuthor('Pathfindr Maps')
 c.drawImage(str(img),x,y,width=576,height=720)
 for link,l,r in [('https://www.pathfindr.world/prints',66,250),('https://www.instagram.com/pathfindrmaps/',345,555),('https://www.facebook.com/1356765257511815',650,834)]:
  c.linkURL(link,(x+l*.64,y+7,x+r*.64,y+23),relative=0,thickness=0)
 c.showPage();c.save()
