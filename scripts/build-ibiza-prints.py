"""Build Ibiza source geometry from cached OSM, AWS Skadi terrain and NOAA ETOPO1.
Source files live in output/ibiza/source; never invent terrain or depth contours.
"""
import json,gzip,math
from pathlib import Path
import numpy as np, contourpy
from shapely.geometry import LineString,box,Point,mapping
from shapely.ops import polygonize,unary_union
ROOT=Path(__file__).resolve().parent.parent
SRC=ROOT/'output/ibiza/source'
raw=json.loads((SRC/'osm.json').read_text())
lines=[LineString([(p['lon'],p['lat']) for p in e['geometry']]) for e in raw['elements'] if e['type']=='way' and e.get('tags',{}).get('natural')=='coastline']
polys=list(polygonize(unary_union(lines)))
assert polys,'OSM coastline must close'
land=unary_union(polys)
main=max(polys,key=lambda g:g.area)
assert main.area>.04 and main.contains(Point(1.43,38.98)), main.bounds
bounds=[1.13,38.79,1.68,39.15];clip=box(.98,38.65,1.83,39.30)
def parts(g):
 if g.is_empty:return []
 if g.geom_type=='LineString':return [g]
 return [p for c in getattr(g,'geoms',[]) for p in parts(c)]
def contours(xs,ys,z,levels,mask,key):
 gen=contourpy.contour_generator(x=xs,y=ys,z=z)
 out=[]
 for level in levels:
  for pts in gen.lines(level):
   for line in parts(LineString(pts).intersection(mask).simplify(.00009)):
    if line.length>.0009:out.append({key:abs(level),'points':[[round(x,6),round(y,6)] for x,y in line.coords]})
 return out
terrain=[]
for lat in (38,39):
 z=np.frombuffer(gzip.decompress((SRC/f'N{lat}E001.hgt.gz').read_bytes()),dtype='>i2');n=int(math.sqrt(z.size));z=z.reshape(n,n)[::-1]
 xs=np.linspace(1,2,n);ys=np.linspace(lat,lat+1,n)
 xi=np.where((xs>=1.12)&(xs<=1.69))[0][::4];yi=np.where((ys>=38.79)&(ys<=39.16))[0][::4]
 terrain+=contours(xs[xi],ys[yi],np.ma.masked_less(z[np.ix_(yi,xi)],-1000),range(25,501,25),land,'height')
a=np.genfromtxt(SRC/'etopo.csv',delimiter=',',skip_header=2);xs=np.unique(a[:,1]);ys=np.unique(a[:,0]);z=a[:,2].reshape(len(ys),len(xs))
depths=contours(xs,ys,z,[-25,-50,-75,-100,-150,-200,-300,-400,-500,-750,-1000],clip.difference(land),'depth')
labels=[]
for e in raw['elements']:
 t=e.get('tags',{});name=t.get('name')
 if e['type']!='node' or not name:continue
 pos=[e['lon'],e['lat']]
 if not main.buffer(.003).covers(Point(pos)):continue
 peak=t.get('natural')=='peak';priority=0 if t.get('place') in ('town','village') else 2
 labels.append(dict(name=name,pos=pos,type='district',priority=priority,essential=True,natural=peak,kind='Summit' if peak else 'Populated Place'))
# Editorial coastal references; coordinates are geographic, never layout offsets.
extras=[('Dalt Vila',1.4353,38.9068),('Cala Comte',1.2217,38.9620),('Cala d’Hort',1.2244,38.8908),('Ses Salines',1.4038,38.8404),('Portinatx',1.5165,39.1106),('Cala Benirràs',1.4535,39.0785),('Es Vedrà',1.1975,38.8661),('Cala Llonga',1.5211,38.9544),('Cala Sant Vicent',1.5924,39.0756),('Cala Tarida',1.235,38.94)]
for name,x,y in extras:
 if not any(l['name'].casefold()==name.casefold() for l in labels):labels.append(dict(name=name,pos=[x,y],type='district',priority=1,essential=True,natural=True,kind='Coastal landmark'))
labels.sort(key=lambda l:l['priority'])
catalog=labels.copy()
major=['Eivissa','Sant Antoni de Portmany','Santa Eulària des Riu','Sant Josep de sa Talaia','Sant Joan de Labritja','Santa Gertrudis de Fruitera','Santa Agnès de Corona','Sant Miquel de Balansat','Sant Mateu d’Albarca','Sant Rafel de sa Creu']
coastal=[n for n,x,y in extras]
selected=[]
for name in major+coastal:
 match=next((p for p in labels if p['name']==name),None)
 if match:selected.append(dict(match,priority=-2 if name in major else -1,memoryPlace=True))
for label in labels:
 if len(selected)>=48:break
 if label['name'].startswith('Urbanització'):continue
 if all(math.hypot((label['pos'][0]-a['pos'][0])*.777,label['pos'][1]-a['pos'][1])>.026 for a in selected):selected.append(dict(label,priority=2))
labels=selected
data=dict(id='ibiza',name='Ibiza',locale='es',region='balearic',fit='contain',bounds=bounds,center=[1.405,38.97],landPolygons=[mapping(p)['coordinates'] for p in polys],terrain=terrain,contours=depths,labels=labels,placeCatalog=catalog,roads=[],surfaces=[],buildings=[],source='OpenStreetMap; AWS Terrain Tiles (Skadi); NOAA ETOPO1 / PacIOOS',attribution='© OpenStreetMap · AWS Terrain Tiles · NOAA ETOPO1',depthUnits='m')
(ROOT/'prints/data/ibiza.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
print(json.dumps({'coast_polygons':len(polys),'terrain_contours':len(terrain),'depth_contours':len(depths),'labels':len(labels),'bounds':main.bounds},indent=2))
