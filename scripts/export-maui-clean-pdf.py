from reportlab.pdfgen import canvas
from pathlib import Path
root=Path(__file__).resolve().parent.parent
folder=root/'output/maui-premade-social-clean-2026-10-05'
for name,page,x,y in [('maui-clean-8x10.pdf',(576,720),0,0),('maui-clean-letter.pdf',(612,792),18,36)]:
 c=canvas.Canvas(str(folder/name),pagesize=page)
 c.setTitle('Maui · Mauka to Makai · Clean 8 × 10')
 c.setAuthor('Pathfindr Maps')
 c.drawImage(str(folder/'clean.png'),x,y,width=576,height=720)
 c.showPage();c.save()
