"""Reproducible island editions using State shoreline, PacIOOS terrain and OSM points.
Run with numpy, shapely, contourpy and requests. Sources cached outside public output.
"""
import json, math, unicodedata, concurrent.futures
from pathlib import Path
import requests, numpy as np, contourpy
from shapely.geometry import shape, box, LineString, Point, mapping
from shapely.ops import unary_union
from shapely.prepared import prep
ROOT=Path(__file__).resolve().parent.parent
SRC=ROOT/'output/print-studio/island-source';SRC.mkdir(parents=True,exist_ok=True)
COAST=json.loads((ROOT/'output/print-studio/hawaii-source/coastline.geojson').read_text())
ISLANDS=[('oahu','Oʻahu','Oahu'),('kauai','Kauaʻi','Kauai'),('hawaii','Hawaiʻi','Hawaii'),('molokai','Molokaʻi','Molokai'),('lanai','Lānaʻi','Lanai'),('niihau','Niʻihau','Niihau'),('kahoolawe','Kahoʻolawe','Kahoolawe')]
LAND=unary_union([shape(f['geometry']) for f in COAST['features'] if f['properties'].get('water')==0])
def get(url,file,params=None):
 p=SRC/file
 if not p.exists():
  r=requests.get(url,params=params,timeout=180);r.raise_for_status();p.write_bytes(r.content)
 return p

def lineparts(g):
 if g.is_empty:return []
 if g.geom_type=='LineString':return [g]
 return [p for child in getattr(g,'geoms',[]) for p in lineparts(child)]
def build(spec):
 id,name,source=spec
 target=unary_union([shape(f['geometry']) for f in COAST['features'] if f['properties'].get('isle','').lower()==source.lower() and f['properties'].get('water')==0])
 if target.is_empty:raise ValueError((id,'Missing coastline',[(f['properties']) for f in COAST['features']]))
 west,south,east,north=target.bounds
 pad=max(east-west,north-south)*.12
 bounds=[round(west-pad,4),round(south-pad,4),round(east+pad,4),round(north+pad,4)]
 west,south,east,north=bounds
 cx=(west+east)/2;cy=(south+north)/2;c=math.cos(math.radians(cy))
 sx=max(east-west,(north-south)/c*768/520)*.54;sy=max(north-south,(east-west)*c*870/768)*.54
 sourceBounds=[round(cx-sx,4),round(cy-sy,4),round(cx+sx,4),round(cy+sy,4)]
 clip=box(*sourceBounds)
 stride=6 if id=='hawaii' else 3
 query=f'z[({sourceBounds[1]}):{stride}:({sourceBounds[3]})][({sourceBounds[0]}):{stride}:({sourceBounds[2]})]'
 grid=get('https://pae-paha.pacioos.hawaii.edu/erddap/griddap/hmrg_bathytopo_50m_mhi.csv?'+query,id+'-elevation-expanded.csv')
 a=np.genfromtxt(grid,delimiter=',',skip_header=2);xs=np.unique(a[:,1]);ys=np.unique(a[:,0]);z=np.ma.masked_invalid(a[:,2].reshape(len(ys),len(xs)))
 gen=contourpy.contour_generator(x=xs,y=ys,z=z);water=clip.difference(LAND);land=LAND.intersection(clip)
 contours=[];terrain=[]
 for level in [-5000,-4000,-3000,-2000,-1500,-1000,-750,-500,-300,-200,-100,-50,25,50,100,150,200,250,500,750,1000,1250,1500,1750,2000,2250,2500,2750,3000,3250,3500,3750,4000]:
  for pts in gen.lines(level):
   for line in lineparts(LineString(pts).intersection(water if level<0 else land).simplify(.00012)):
    if len(line.coords)>2 and line.length>.002:
     (contours if level<0 else terrain).append({'depth' if level<0 else 'height':abs(level),'points':[[round(x,6),round(y,6)] for x,y in line.coords]})
 raw=json.loads((SRC/'gnis.json').read_text())
 major={'honolulu','kailua','kaneohe','haleiwa','waianae','kapolei','waipahu','wahiawa','laie','kahuku','waimanalo','ewa beach','lihue','kapaa','hanalei','koloa','waimea','hanapepe','kekaha','princeville','kilauea','hilo','kailua-kona','kailua','waimea','honokaa','pahoa','volcano','naalehu','ocean view','captain cook','kealakekua','kaunakakai','maunaloa','kualapuu','kalaupapa','halawa','lanai city','puuwai','mauna loa','mauna kea','kilauea','waialeale','lanaihale','pakaalana','puanai','haleakala'}
 def plain(n):return ''.join(c for c in unicodedata.normalize('NFD',n).lower() if not unicodedata.combining(c) and c not in "ʻ‘’'")
 nearLand=prep(target.buffer(.015))
 labels=[];seen=set()
 for e in sorted(raw['features'],key=lambda f:f['properties']['feature_class']!='Populated Place'):
  t=e['properties'];n=unicodedata.normalize('NFC',t['feature_name']);kind=t['feature_class'];pos=e['geometry']['coordinates']
  if not n or n in seen or '(historical)' in n or not nearLand.covers(Point(pos)):continue
  seen.add(n);priority=0 if plain(n) in major else 1 if kind=='Populated Place' else 2 if kind in ['Beach','Bay','Summit'] else 3
  labels.append({'name':n,'pos':pos,'type':'district','priority':priority,'essential':priority<2,'natural':kind!='Populated Place','population':0,'source':'https://geodata.hawaii.gov/arcgis/rest/services/HistoricCultural/MapServer/2','featureId':t['feature_id'],'kind':kind})
 labels.sort(key=lambda l:(l['priority'],l['name']))
 # Natural features are selected spatially, not by changing their coordinates.
 accepted=[]
 for label in labels:
  distance=.035 if id=='hawaii' else .016
  if label['priority']<2 or all(math.hypot(label['pos'][0]-p['pos'][0],label['pos'][1]-p['pos'][1])>distance for p in accepted):accepted.append(label)
 catalog=labels;labels=accepted[:180]
 polys=[]
 for g in getattr(land,'geoms',[land]):
  if g.geom_type=='Polygon':polys.append(mapping(g)['coordinates'])
 contextNames={'Maui':'Maui','Lanai':'Lānaʻi','Molokai':'Molokaʻi','Oahu':'Oʻahu','Kauai':'Kauaʻi','Niihau':'Niʻihau','kahoolawe':'Kahoʻolawe','Hawaii':'Hawaiʻi'}
 context=[]
 for f in COAST['features']:
  rawName=f['properties']['isle'];g=shape(f['geometry'])
  if rawName.lower()!=id and f['properties']['water']==0 and g.area>.01:
   pt=g.representative_point();context.append({'name':contextNames[rawName],'pos':[pt.x,pt.y]})
 data={'contextIslands':context,'id':id,'name':name,'subtitle':name.upper()+' · HAWAIIAN ARCHIPELAGO','region':'hawaii','fit':'contain','bounds':bounds,'center':[(west+east)/2,(south+north)/2],'landPolygons':polys,'contours':contours,'terrain':terrain,'labels':labels,'placeCatalog':catalog,'roads':[],'surfaces':[],'buildings':[],'source':'Hawaiʻi Statewide GIS; UH HMRG / PacIOOS; USGS GNIS','sampleMeters':stride*50,'depthUnits':'m','attribution':'© USGS GNIS contributors; UH HMRG / PacIOOS; Hawaiʻi Statewide GIS'}
 (ROOT/f'prints/data/{id}.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
 print(id,len(labels),'labels',len(contours),'ocean contours',len(terrain),'land contours',flush=True)
 return {'id':id,'name':name,'bounds':bounds,'labels':len(labels),'contours':len(contours),'terrain':len(terrain)}
if __name__=='__main__':
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool: results=list(pool.map(build,ISLANDS))
 (SRC/'build-report.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
