"""Fetch actual lead photographs from Wikipedia's public page-summary API."""
import json,urllib.request,urllib.parse,pathlib,concurrent.futures,re,time
from PIL import Image,ImageDraw,ImageFont
ROOT=pathlib.Path(__file__).resolve().parents[2]/'assets/landmarks'
CITIES={
'london': [('big-ben','Big Ben','Big_Ben'),('tower-bridge','Tower Bridge','Tower_Bridge'),('london-eye','London Eye','London_Eye'),('st-pauls','St Paul’s Cathedral',"St_Paul%27s_Cathedral"),('buckingham-palace','Buckingham Palace','Buckingham_Palace'),('tower-of-london','Tower of London','Tower_of_London'),('westminster-abbey','Westminster Abbey','Westminster_Abbey'),('the-shard','The Shard','The_Shard'),('the-gherkin','The Gherkin','30_St_Mary_Axe'),('british-museum','British Museum','British_Museum')],
'paris':[('eiffel-tower','Eiffel Tower','Eiffel_Tower'),('arc-de-triomphe','Arc de Triomphe','Arc_de_Triomphe'),('louvre','Louvre & Pyramid','Louvre_Pyramid'),('notre-dame','Notre-Dame','Notre-Dame_de_Paris'),('sacre-coeur','Sacré-Cœur','Sacr%C3%A9-C%C5%93ur,_Paris'),('les-invalides','Les Invalides','Les_Invalides'),('pantheon-paris','Panthéon','Panth%C3%A9on'),('palais-garnier','Palais Garnier','Palais_Garnier'),('centre-pompidou','Centre Pompidou','Centre_Pompidou'),('moulin-rouge','Moulin Rouge','Moulin_Rouge')],
'rome':[('colosseum','Colosseum','Colosseum'),('pantheon-rome','Pantheon','Pantheon,_Rome'),('trevi-fountain','Trevi Fountain','Trevi_Fountain'),('spanish-steps','Spanish Steps','Spanish_Steps'),('castel-sant-angelo','Castel Sant’Angelo',"Castel_Sant%27Angelo"),('st-peters','St Peter’s · Vatican City',"St._Peter%27s_Basilica"),('roman-forum','Roman Forum','Roman_Forum'),('vittoriano','Vittoriano','Vittoriano'),('piazza-navona','Piazza Navona','Piazza_Navona'),('pyramid-cestius','Pyramid of Cestius','Pyramid_of_Cestius')]
}
def fetch(item):
 city,slug,name,title=item;r=ROOT/city/'references';r.mkdir(parents=True,exist_ok=True)
 row={'id':slug,'name':name,'page':'https://en.wikipedia.org/wiki/'+title}
 try:
  u='https://en.wikipedia.org/api/rest_v1/page/summary/'+title
  req=urllib.request.Request(u,headers={'User-Agent':'PathfindrLandmarkReferenceStudy/1.0'})
  doc=json.load(urllib.request.urlopen(req,timeout=25));u=doc.get('thumbnail',doc.get('originalimage'))['source'];u=re.sub(r'/\d+px-', '/960px-',u)
  row['image']=u;ext=pathlib.Path(urllib.parse.urlparse(u).path).suffix
  row['file']=slug+ext
  data=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'PathfindrLandmarkReferenceStudy/1.0'}),timeout=30).read()
  (r/row['file']).write_bytes(data);row['downloaded']=True
 except Exception as e:row['error']=str(e)
 return city,row
rows={c:[] for c in CITIES}
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
 for c,r in pool.map(fetch,[(c,*a) for c,aa in CITIES.items() for a in aa]):
  rows[c].append(r);print(c,r['id'],r.get('error','downloaded'),flush=True)
for c,rr in rows.items():
 r=ROOT/c/'references';(r/'sources.json').write_text(json.dumps(rr,indent=2,ensure_ascii=False))
 out=Image.new('RGB',(1800,820),'#15202a');d=ImageDraw.Draw(out);font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',21)
 for i,a in enumerate(rr):
  x=(i%5)*360;y=(i//5)*410
  if a.get('downloaded'):
   im=Image.open(r/a['file']).convert('RGB');im.thumbnail((350,370));out.paste(im,(x+(350-im.width)//2,y+(370-im.height)//2))
  d.text((x+8,y+375),a['name'],font=font,fill='#eee1cf')
 out.save(r/'photo-board.jpg',quality=92)
