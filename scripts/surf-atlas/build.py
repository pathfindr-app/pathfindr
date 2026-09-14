"""Reproducible Hawaiian surf atlas design proofs. Geographic data, vector type.

Run: output/surf-atlas/.venv/bin/python scripts/surf-atlas/build.py
The experimental Forge3D pass is independently retained, but is not used when
it returns a diagnostic frame. This renderer uses deterministic DEM hillshade.
"""
from pathlib import Path
import json, math, hashlib
import numpy as np
from scipy.interpolate import RegularGridInterpolator
from scipy.ndimage import gaussian_filter, distance_transform_edt, spline_filter, map_coordinates
from scipy.io import netcdf_file
import contourpy
from shapely.geometry import LineString
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from PIL import Image
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor, Color
import pymupdf as fitz

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'output/surf-atlas'; OUT.mkdir(exist_ok=True,parents=True)
PDF=ROOT/'output/pdf';PDF.mkdir(exist_ok=True,parents=True)
for name,file in [('Atlas','EBGaramond.ttf'),('Italic','EBGaramond-Italic.ttf')]:
 pdfmetrics.registerFont(TTFont(name,str(ROOT/'prints/assets/fonts'/file)))
INK='#254a43'; FAINT='#70887c'; PAPER='#f4efdf'; GOLD='#aa8150'; RUST='#a35a3b'
OCEAN='#bdcfc6'; LAND='#d8ddbc'
W,H=1200,1800
ISLANDS={k:json.loads((ROOT/f'prints/data/{k}.json').read_text()) for k in ['kauai','oahu','molokai','lanai','maui','hawaii','niihau','kahoolawe']}
COAST=json.loads((ROOT/'output/print-studio/hawaii-source/coastline.geojson').read_text())

# Representative editorial anchors; not takeoff points or access instructions.
GROUPS=[('KAUAʻI',[
 ('Hanalei Bay',-159.501,22.212),('Tunnels',-159.566,22.225),('Anahola',-159.301,22.148),
 ('Kalapaki',-159.351,21.955),('Poʻipū',-159.454,21.871),('Kekaha',-159.718,21.968)]),
 ('OʻAHU',[
 ('Haleʻiwa',-158.116,21.595),('Waimea Bay',-158.067,21.643),('Pipeline',-158.053,21.665),
 ('Sunset Beach',-158.041,21.681),('Mākaha',-158.220,21.477),('Waikīkī',-157.831,21.274),
 ('Sandy Beach',-157.673,21.286),('Makapuʻu',-157.653,21.310)]),
 ('MAUI',[
 ('Honolua Bay',-156.639,21.014),('Peʻahi',-156.298,20.944),('Hoʻokipa',-156.355,20.935),
 ('Kahului Harbor',-156.472,20.904),('Lāhainā Harbor',-156.678,20.870),('Launiupoko',-156.654,20.842)]),
 ('HAWAIʻI',[
 ('Honoliʻi',-155.089,19.759),('Banyans',-155.988,19.606),('Kahaluʻu',-155.966,19.579),
 ('Pine Trees',-156.039,19.690)])]
SPOTS=[]
for island,rows in GROUPS:
 for name,lon,lat in rows:SPOTS.append(dict(id=len(SPOTS)+1,name=name,lon=lon,lat=lat,island=island,status='representative editorial anchor; location review pending'))
(OUT/'surf-locations.json').write_text(json.dumps(SPOTS,ensure_ascii=False,indent=2))

def col(s):return HexColor(s)
def rgb(s):return np.array([int(s[i:i+2],16) for i in (1,3,5)],dtype=float)

class Plate:
 def __init__(self,name):
  self.path=PDF/f'{name}-24x36-proof.pdf'
  self.c=canvas.Canvas(str(self.path),pagesize=(1728,2592),pageCompression=1)
  self.c.setTitle(name.replace('-',' ').title()+' | Pathfindr Prints')
  self.c.setAuthor('Pathfindr Prints · Hawaiʻi')
  self.c.scale(1.44,1.44)
  self.rect(0,0,W,H,PAPER)
 def rect(self,x,y,w,h,fill=None,stroke=None,lw=.5):
  c=self.c;c.setLineWidth(lw)
  if fill:c.setFillColor(col(fill))
  if stroke:c.setStrokeColor(col(stroke))
  c.rect(x,H-y-h,w,h,fill=bool(fill),stroke=bool(stroke))
 def line(self,pts,color=INK,lw=.5):
  c=self.c;c.setStrokeColor(col(color));c.setLineWidth(lw);p=c.beginPath()
  p.moveTo(pts[0][0],H-pts[0][1])
  for x,y in pts[1:]:p.lineTo(x,H-y)
  c.drawPath(p)
 def text(self,s,x,y,size=15,font='Atlas',color=INK,align='left',space=0,angle=0):
  c=self.c;c.saveState();c.translate(x,H-y);c.rotate(angle)
  c.setFillColor(col(color));t=c.beginText();t.setFont(font,size)
  length=pdfmetrics.stringWidth(s,font,size)+max(0,len(s)-1)*space
  t.setTextOrigin(-length/2 if align=='center' else -length if align=='right' else 0,0)
  t.setCharSpace(space);t.textOut(s);c.drawText(t);c.restoreState()
 def paragraph(self,s,x,y,width,size=15,leading=19,color=INK,font='Atlas'):
  words=s.split();line=''
  for word in words:
   new=(line+' '+word).strip()
   if pdfmetrics.stringWidth(new,font,size)>width and line:
    self.text(line,x,y,size,font,color);y+=leading;line=word
   else:line=new
  if line:self.text(line,x,y,size,font,color);y+=leading
  return y
 def circle(self,x,y,r,fill=PAPER,stroke=INK,lw=.6):
  c=self.c;c.setLineWidth(lw);c.setFillColor(col(fill));c.setStrokeColor(col(stroke));c.circle(x,H-y,r,fill=1,stroke=1)
 def pin(self,n,x,y,r=8):
  self.circle(x,y,r,PAPER,RUST,.8);self.text(f'{n:02}',x,y+3.2,10,color=RUST,align='center')
 def image(self,path,x,y,w,h):self.c.drawImage(str(path),x,H-y-h,w,h,mask='auto')
 def finish(self):
  self.c.showPage();self.c.save()
  doc=fitz.open(self.path);page=doc[0]
  page.get_pixmap(matrix=fitz.Matrix(1,1),alpha=False).save(OUT/(self.path.stem.replace('-24x36-proof','')+'.png'))
  return self.path

def compass(p,x,y,r=26):
 p.circle(x,y,r,PAPER,FAINT,.6);p.circle(x,y,r*.75,PAPER,FAINT,.35)
 for ang in range(0,360,45):
  a=math.radians(ang);b=a+math.pi/2;rr=r*1.4 if ang%90==0 else r*.8
  pts=[(x+math.sin(a)*rr,y-math.cos(a)*rr),(x+math.sin(b)*r*.16,y-math.cos(b)*r*.16),(x,y),(x-math.sin(b)*r*.16,y+math.cos(b)*r*.16),(x+math.sin(a)*rr,y-math.cos(a)*rr)]
  p.line(pts,INK,.65)
 p.text('N',x,y-r*1.7,12,'Italic',align='center')

def header(p,num,title,subtitle):
 p.text('PATHFINDR  /  HAWAIʻI',60,55,12,space=1.7)
 p.text(f'THE SURF COLLECTION     /     PLATE {num}',1140,55,11,align='right',space=1.2)
 p.line([(60,74),(1140,74)],GOLD,.65)
 p.text('AN ATLAS OF LAND & OCEAN',600,126,14,align='center',space=4)
 p.text(title,600,237,113 if title=='HAWAIʻI' else 84,align='center',space=3 if title=='HAWAIʻI' else 1)
 p.text(subtitle,600,279,17,'Italic',align='center')
 p.line([(440,302),(565,302)],GOLD,.5);p.line([(635,302),(760,302)],GOLD,.5)
 p.text('✦' if False else '+',600,308,21,align='center',color=GOLD)

def footer(p,num):
 p.line([(60,1714),(1140,1714)],GOLD,.6)
 p.text('The places that stay with us.',60,1746,19,'Italic')
 p.text('PATHFINDR PRINTS',1140,1744,12,align='right',space=2)
 p.text('DESIGNED IN HAWAIʻI   ·   STUDIO PROOF  /  SEPTEMBER 2026',60,1772,8,space=.8,color=FAINT)
 p.text(f'{num}   /   THE HAWAIIAN SURF ATLAS',1140,1772,8,align='right',space=.8,color=FAINT)

def readgrid(path):
 if path.suffix=='.nc':
  with netcdf_file(path,mmap=False) as d:
   xs=d.variables['longitude'].data.copy();ys=d.variables['latitude'].data.copy()
   z=d.variables['elev' if 'elev' in d.variables else 'z'].data.copy().astype(np.float32)
 else:
  a=np.genfromtxt(path,delimiter=',',skip_header=2);xs=np.unique(a[:,1]);ys=np.unique(a[:,0]);z=a[:,2].reshape(len(ys),len(xs)).astype(np.float32)
 if ys[0]>ys[-1]:ys=ys[::-1];z=z[::-1]
 if xs[0]>xs[-1]:xs=xs[::-1];z=z[:,::-1]
 return xs,ys,z

def loadgrid(path,retain_missing=False):
 xs,ys,z=readgrid(path)
 # Missing survey cells must never become artificial 5 km-deep holes.
 missing=~np.isfinite(z)
 nearest=distance_transform_edt(missing,return_distances=False,return_indices=True)
 z[missing]=z[tuple(nearest[:,missing])]
 z=gaussian_filter(z,.35)
 coeff=spline_filter(z,order=3,output=np.float32)
 def sample(points):
  yy=(points[...,0]-ys[0])/(ys[1]-ys[0]);xx=(points[...,1]-xs[0])/(xs[1]-xs[0])
  result=map_coordinates(coeff,[yy,xx],order=3,prefilter=False,mode='constant',cval=np.nan)
  if retain_missing:
   bad=map_coordinates(missing.astype(np.uint8),[yy,xx],order=0,mode='constant',cval=1)>0
   result[bad]=np.nan
  return result
 return sample
GRIDS={}
def field(which,bounds,nx,ny):
 if which not in GRIDS:
  file=OUT/'sources/hawaii-200m.nc' if which=='hawaii' else OUT/'sources/north-shore-50m.csv'
  GRIDS[which]=loadgrid(file)
 xx,yy=np.meshgrid(np.linspace(bounds[0],bounds[2],nx),np.linspace(bounds[3],bounds[1],ny))
 points=np.stack([yy,xx],axis=-1);z=GRIDS[which](points)
 if which=='north-shore':
  if 'usgs10' not in GRIDS:GRIDS['usgs10']=loadgrid(OUT/'sources/north-shore-usgs-10m.nc',True)
  fine=GRIDS['usgs10'](points)
  z=np.where(np.isfinite(fine)&(fine>0),fine,z)
 return z

def relief(which,bounds,nx,ny):
 path=OUT/f'{which}-cartographic-relief.png'
 # Render in overlapping strips: full 300 ppi output without enormous float arrays.
 image=Image.new('RGB',(nx,ny))
 for start in range(0,ny,256):
  stop=min(ny,start+256);lo=max(0,start-8);hi=min(ny,stop+8)
  top=bounds[3]-(bounds[3]-bounds[1])*lo/(ny-1)
  bottom=bounds[3]-(bounds[3]-bounds[1])*(hi-1)/(ny-1)
  tile_bounds=(bounds[0],bottom,bounds[2],top)
  tile=relief_strip(which,tile_bounds,nx,hi-lo)
  image.paste(Image.fromarray(tile[start-lo:stop-lo]),(0,start))
 image.save(path)
 return path

def relief_strip(which,bounds,nx,ny):
 z=field(which,bounds,nx,ny);z=np.nan_to_num(z,nan=-5500)
 meters_x=(bounds[2]-bounds[0])*111320*math.cos(math.radians((bounds[1]+bounds[3])/2))/nx
 meters_y=(bounds[3]-bounds[1])*111320/ny
 # Soft broad light with a finer slope pass. Elevations themselves are unchanged.
 exaggeration=2.0 if which=='hawaii' else 1.35
 dy,dx=np.gradient(gaussian_filter(z,.7),meters_y,meters_x)
 dx*=exaggeration;dy*=exaggeration
 length=np.sqrt(dx*dx+dy*dy+1)
 light=(-dx*-.50-dy*-.50+.707)/length
 detail=z-gaussian_filter(z,5)
 shade=np.clip((light-.707)*.70,-.28,.22)
 # The surveyed shoreline, rather than a coarse elevation threshold, defines ink.
 land=rasterize([(f['geometry'],1) for f in COAST['features'] if f['properties'].get('water')==0],out_shape=(ny,nx),transform=from_bounds(*bounds,nx,ny),fill=0).astype(bool)
 sea_stops=[-6000,-4500,-2500,-800,-100,0]
 sea_colors=['#88ada9','#9bb9b2','#b1c8be','#bfd3c8','#cadbd0','#cfdfd3']
 land_stops=[0,250,900,2000,4200]
 land_colors=['#eee5c8','#dcddba','#bfc6a2','#c4c7a8','#e5ddc2']
 sea=np.stack([np.interp(z,sea_stops,[rgb(c)[i] for c in sea_colors]) for i in range(3)],axis=-1)
 earth=np.stack([np.interp(z,land_stops,[rgb(c)[i] for c in land_colors]) for i in range(3)],axis=-1)
 arr=np.where(land[...,None],earth,sea)
 if which=='north-shore':shade=np.where(land,shade*.52,shade*.80)
 arr*=1+shade[...,None]
 # Reproducible fine grain, below the geographic detail and type.
 arr+=np.random.default_rng(12).normal(0,.65,z.shape)[...,None]
 return np.uint8(np.clip(arr,0,255))

class Map:
 def __init__(self,p,x,y,w,h,bounds):self.p=p;self.x=x;self.y=y;self.w=w;self.h=h;self.b=bounds
 def xy(self,lon,lat):
  a,b,c,d=self.b;return self.x+(lon-a)/(c-a)*self.w,self.y+(d-lat)/(d-b)*self.h
 def clip(self):
  self.p.c.saveState();path=self.p.c.beginPath();path.rect(self.x,H-self.y-self.h,self.w,self.h);self.p.c.clipPath(path,stroke=0)
 def unclip(self):self.p.c.restoreState()
 def path(self,pts,color,lw=.4):
  self.p.line([self.xy(*v) for v in pts],color,lw)
 def base(self,which,scale=2):
  self.p.image(relief(which,self.b,int(self.w*scale),int(self.h*scale)),self.x,self.y,self.w,self.h)
  self.clip()
  # State geographic shorelines remain vector paths.
  for f in COAST['features']:
   if f['properties'].get('water')!=0:continue
   geo=f['geometry'];polys=geo['coordinates'] if geo['type']=='MultiPolygon' else [geo['coordinates']]
   for poly in polys:
    for ring in poly:self.path(ring,INK,.65)
  self.unclip()
 def frame(self,step=.5):
  p=self.p;a,b,c,d=self.b
  self.clip()
  for lon in np.arange(math.ceil(a/step)*step,c,step):
   x,_=self.xy(lon,b);p.line([(x,self.y),(x,self.y+self.h)],'#9bb6aa',.3)
  for lat in np.arange(math.ceil(b/step)*step,d,step):
   _,y=self.xy(a,lat);p.line([(self.x,y),(self.x+self.w,y)],'#9bb6aa',.3)
  self.unclip()
  p.rect(self.x,self.y,self.w,self.h,stroke=INK,lw=.7)
  p.rect(self.x-5,self.y-5,self.w+10,self.h+10,stroke=GOLD,lw=.4)
  for lon in np.arange(math.ceil(a/step)*step,c,step):
   x,_=self.xy(lon,b)
   p.line([(x,self.y-5),(x,self.y-11)],INK,.5)
   p.text(f'{abs(lon):g}° W',x,self.y-17,9,'Italic',align='center')
  for lat in np.arange(math.ceil(b/step)*step,d,step):
   _,y=self.xy(a,lat);p.line([(self.x-5,y),(self.x-11,y)],INK,.5)
   p.text(f'{lat:g}° N',self.x-17,y,9,'Italic',align='center',angle=90)
 def label(self,s,lon,lat,size=15,font='Atlas',color=INK,space=0):
  x,y=self.xy(lon,lat);self.p.text(s,x,y,size,font,color,'center',space)
 def contours(self,which,marine=True):
  self.clip()
  if which=='north-shore':
   key='marine' if marine else 'terrain'
   if key not in NEW_CONTOURS:
    source=OUT/'sources'/('north-shore-50m.csv' if marine else 'north-shore-usgs-10m.nc')
    xs,ys,z=readgrid(source)
    gen=contourpy.contour_generator(x=xs,y=ys,z=np.ma.masked_invalid(z))
    levels=[-1000,-750,-500,-300,-200,-100,-50] if marine else [25,50,100,200,300,400,500,600,700,800,900,1000]
    NEW_CONTOURS[key]=[(level,list(LineString(pts).simplify(.000008).coords)) for level in levels for pts in gen.lines(level) if len(pts)>4]
   for level,pts in NEW_CONTOURS[key]:self.path(pts,'#789b91' if marine else '#8a9d7a',.32 if marine else .18)
   self.unclip();return
  for island in ([ISLANDS['oahu']] if which=='north-shore' else ISLANDS.values()):
   for r in island['contours'] if marine else island['terrain']:
    if which=='hawaii' and r.get('depth',0) not in [100,500,1000,2000,3000,4000,5000]:continue
    self.path(r['points'],'#789b91' if marine else '#7f9878',.36 if marine else .22)
  self.unclip()

NEW_CONTOURS={}

def scalebar(p,m,km,x,y):
 degrees=km/(111.32*math.cos(math.radians((m.b[1]+m.b[3])/2)))
 width=degrees/(m.b[2]-m.b[0])*m.w
 for i in range(4):p.rect(x+i*width/4,y,width/4,4,INK if i%2==0 else PAPER,INK,.4)
 p.text('0',x,y+17,10);p.text(f'{km:g} km',x+width,y+17,10,align='right')

def deconflict(points,rect,radius=10):
 out=np.array(points,float);anchors=out.copy()
 for _ in range(180):
  push=(anchors-out)*.012
  for i in range(len(out)):
   for j in range(i):
    v=out[i]-out[j];d=np.linalg.norm(v)
    if d<radius*2+2:
     if d<.001:v=np.array([.5,1]);d=np.linalg.norm(v)
     delta=v/d*(radius*2+2-d)*.28;push[i]+=delta;push[j]-=delta
  out+=push
 return out

def main_atlas():
 p=Plate('hawaiian-islands-surf-atlas');header(p,'01','HAWAIʻI','A surf atlas of the Hawaiian Islands')
 # North-up local equidistant plate, aspect corrected at 20.75 degrees north.
 bounds=(-160.55,18.72,-154.45,22.72)
 m=Map(p,60,351,1080,758,bounds);m.base('hawaii',6);m.frame(.5);m.contours('hawaii')
 m.label('N O R T H   P A C I F I C   O C E A N',-156.47,22.05,17,'Italic',FAINT)
 m.label('THE HAWAIIAN ARCHIPELAGO',-158.7,19.4,12,'Atlas',FAINT,1.7)
 # Carefully placed island labels sit clear of the numbered shore references.
 for name,lon,lat,size in [('KAUAʻI',-159.50,22.40,25),('NIʻIHAU',-160.15,21.60,15),('OʻAHU',-158.15,21.08,25),('MOLOKAʻI',-157.05,21.41,17),('LĀNAʻI',-157.12,20.56,16),('MAUI',-156.02,21.05,25),('KAHOʻOLAWE',-156.88,20.35,12),('HAWAIʻI',-155.45,19.55,34)]:
  m.label(name,lon,lat,size,space=1.2)
 for label,lon,lat in [('Kaʻieʻie Waho Channel',-159.0,21.6),('Kaiwi Channel',-157.54,21.10),('ʻAlenuihāhā Channel',-155.85,20.40)]:m.label(label,lon,lat,12,'Italic',FAINT)
 anchors=[m.xy(s['lon'],s['lat']) for s in SPOTS];positions=deconflict(anchors,(60,351,1080,758),9)
 for s,a,pos in zip(SPOTS,anchors,positions):
  p.line([a,tuple(pos)],RUST,.6);p.circle(*a,1.8,RUST,RUST,.1);p.pin(s['id'],*pos,8)
 compass(p,130,1009,25);scalebar(p,m,100,210,1054)
 p.text('Shorelines, mountain relief & the ocean floor',60,1142,16,'Italic')
 p.text('24 SELECTED LOCATIONS   /   8 ISLANDS',1140,1142,11,align='right',space=1)
 p.line([(60,1164),(1140,1164)],GOLD,.5)
 offset=0
 for i,(name,rows) in enumerate(GROUPS):
  x=60+i*275;p.text(name,x,1200,22,space=2)
  p.text(f'{len(rows):02}  /  SELECTED SURF COASTS',x,1222,8,color=FAINT,space=1)
  for j,(label,lon,lat) in enumerate(rows):
   n=offset+j+1;y=1258+j*27
   p.text(f'{n:02}',x,y,12,color=RUST);p.text(label,x+29,y,17)
  offset+=len(rows)
 p.line([(60,1480),(1140,1480)],GOLD,.5)
 p.text('An ocean connects them.',60,1529,31,'Italic')
 p.paragraph('An island chain seen through its surf coasts. Twenty-four selected places, from Kauaʻi to Hawaiʻi, set among volcanic mountains, inter-island channels and the slopes hidden beneath the sea.',60,1563,570,17,23)
 p.text('READING THE PLATE',720,1525,11,space=2)
 p.paragraph('Numbered circles locate selected surf areas. Fine ocean lines trace measured depth contours. Shaded relief describes the shape of land and seafloor.',720,1555,420,15,20)
 p.text('Land & ocean data: UH HMRG / PacIOOS; Hawaiʻi Statewide GIS.',60,1667,10,color=FAINT)
 p.text('Representative surf-area anchors; editorial review pending. Not for navigation or access guidance.',60,1684,10,color=FAINT)
 footer(p,'01');return p.finish()

NORTH=[('Haleʻiwa',-158.116,21.595,'The western anchor'),('Laniakea',-158.086,21.620,'An open coastal reach'),
 ('Chun’s Reef',-158.077,21.624,'Between bay and headland'),('Waimea Bay',-158.067,21.643,'A bay with a long memory'),
 ('Pipeline',-158.053,21.665,'Off the sands of ʻEhukai'),('Rocky Point',-158.047,21.671,'The next headland'),
 ('Sunset Beach',-158.041,21.681,'A broad sweep of coast'),('Velzyland',-158.028,21.685,'The eastern end of the study')]

def north_atlas():
 p=Plate('oahu-north-shore-surf-atlas');header(p,'02','NORTH SHORE','Oʻahu  /  A study of coast, contour & surf')
 bounds=(-158.185,21.535,-157.935,21.76);m=Map(p,60,351,1080,1045,bounds)
 m.base('north-shore',6);m.frame(.05);m.contours('north-shore');m.contours('north-shore',False)
 m.label('N O R T H   P A C I F I C',-158.104,21.733,19,'Italic',FAINT)
 m.label('O C E A N',-158.104,21.721,14,'Italic',FAINT)
 # Parallel, ordered offshore labels keep geographic anchors fixed.
 dest=[(155,1125),(200,993),(220,903),(300,800),(430,666),(520,601),(660,530),(800,488)]
 for i,((name,lon,lat,note),(x,y)) in enumerate(zip(NORTH,dest),1):
  a=m.xy(lon,lat)
  if a[1]>y+22:
   p.line([a,(x+20,y+22),(x,y+22)],RUST,.85)
  else:
   tw=pdfmetrics.stringWidth(name,'Atlas',27)
   p.line([a,(x+tw+12,y-5)],RUST,.85)
  p.circle(*a,4.4,PAPER,RUST,1.25)
  p.text(f'{i:02}',x-25,y,12,color=RUST)
  p.text(name,x,y,27,color='#173c34')
 m.label('WAIMEA VALLEY',-158.025,21.610,18,space=2)
 m.label('OʻAHU',-157.988,21.574,37,color=FAINT,space=5)
 m.label('Haleʻiwa',-158.105,21.579,18,'Italic')
 m.label('Pūpūkea',-158.033,21.646,16,'Italic')
 m.label('Kahuku',-157.959,21.674,16,'Italic')
 # Depth numerals are anchored to actual source contour vertices.
 for depth in [100,500,1000]:
  candidates=[q for r in ISLANDS['oahu']['contours'] if r['depth']==depth for q in r['points'] if -158.165<q[0]<-158.10 and 21.69<q[1]<21.745]
  if candidates:
   lon,lat=candidates[len(candidates)//2];m.label(f'{depth:,} m',lon,lat,11,'Italic',FAINT)
 compass(p,139,1287,28);scalebar(p,m,5,211,1336)
 p.text('Eight selected breaks along Oʻahu’s northern coast',60,1431,18,'Italic')
 p.line([(60,1453),(1140,1453)],GOLD,.5)
 for x,title,copy in [
  (60,'THE COAST','A close reading of a familiar shoreline: Haleʻiwa, Waimea, ʻEhukai and Sunset. The labels step offshore so the coast remains visible.'),
  (435,'THE OCEAN','Measured bathymetry continues the landscape beneath the water. Contours and relief show broad terrain, not individual reef or takeoff geometry.'),
  (810,'THE SEASON','Winter brings the North Shore’s celebrated large surf. This plate records place and landscape; it does not describe today’s conditions.')]:
  p.text(title,x,1497,12,space=2);p.paragraph(copy,x,1531,325,17,23)
 p.text('Land: USGS 10 m DEM. Bathymetry: HMRG 50 m / PacIOOS. Shoreline: Hawaiʻi Statewide GIS.',60,1660,10,color=FAINT)
 p.text('Representative surf-area anchors; editorial review pending. Not for navigation or access guidance.',60,1678,10,color=FAINT)
 footer(p,'02');return p.finish()

def board():
 c=canvas.Canvas(str(OUT/'collection-board.pdf'),pagesize=(1800,1500));c.setFillColor(col('#233e37'));c.rect(0,0,1800,1500,fill=1,stroke=0)
 c.setFillColor(col(PAPER));c.setFont('Atlas',55);c.drawString(78,1390,'The Hawaiian Surf Atlas')
 c.setFont('Atlas',16);c.drawString(82,1354,'PATHFINDR PRINTS     /     TWO STUDIES OF LAND & OCEAN')
 for i,name in enumerate(['hawaiian-islands-surf-atlas','oahu-north-shore-surf-atlas']):
  x=80+i*870
  c.setFillColor(col('#152d27'));c.rect(x+12,120,800,1200,fill=1,stroke=0)
  c.drawImage(str(OUT/f'{name}.png'),x,132,800,1200)
 c.setFillColor(col(PAPER));c.setFont('Italic',20);c.drawString(80,66,'Made of islands. Shaped by the sea.')
 c.setFont('Atlas',11);c.drawRightString(1750,66,'DESIGN PROOFS  /  SEPTEMBER 2026');c.showPage();c.save()
 d=fitz.open(OUT/'collection-board.pdf');d[0].get_pixmap(matrix=fitz.Matrix(1.5,1.5),alpha=False).save(OUT/'collection-board.png')

if __name__=='__main__':
 paths=[main_atlas(),north_atlas()];board()
 for path in paths:
  d=fitz.open(path);assert len(d)==1 and tuple(d[0].rect)==(0,0,1728,2592)
  assert 'PATHFINDR' in d[0].get_text()
 print('Verified two 24 × 36 inch PDF proofs, preview images and collection board.')
