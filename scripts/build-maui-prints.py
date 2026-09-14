"""Build the Maui print pack. Requires numpy, shapely and contourpy.
Inputs are pinned public source responses under output/print-studio/hawaii-source.
HMRG's 50 m grid is sampled every sixth cell (~300 m) for island-scale contours.
"""
import json, unicodedata
from pathlib import Path
import numpy as np
import contourpy
from shapely.geometry import shape, box, LineString, mapping
from shapely.ops import unary_union
root=Path(__file__).resolve().parent.parent
src=root/'output/print-studio/hawaii-source'
bounds=[-157.1,20.25,-155.7,21.25]
coast=json.loads((src/'coastline.geojson').read_text())
land=unary_union([shape(f['geometry']) for f in coast['features'] if f['properties'].get('water')==0])
clip=box(*bounds)
water=clip.difference(land)
arr=np.genfromtxt(src/'maui-elevation.csv',delimiter=',',skip_header=2)
ys=np.unique(arr[:,0]); xs=np.unique(arr[:,1]); z=arr[:,2].reshape(len(ys),len(xs))
z=np.ma.masked_invalid(z)
gen=contourpy.contour_generator(x=xs,y=ys,z=z)
def lineparts(g):
 if g.is_empty:return []
 if g.geom_type=='LineString':return [list(g.coords)]
 return [p for child in getattr(g,'geoms',[]) for p in lineparts(child)]
contours=[];terrain=[]
for level in [-4000,-3000,-2000,-1500,-1000,-750,-500,-300,-200,-100,-50,25,50,100,150,200,250,500,750,1000,1500,2000,2500,3000]:
 for points in gen.lines(level):
  geom=LineString(points).intersection(water if level<0 else land.intersection(clip)).simplify(.00015)
  for line in lineparts(geom):
   if len(line)>2 and LineString(line).length>.001:
    (contours if level<0 else terrain).append({'depth' if level<0 else 'height':abs(level),'points':[[round(x,6),round(y,6)] for x,y in line]})
polygons=[]
for f in coast['features']:
 if f['properties'].get('water')!=0:continue
 geo=f['geometry'];polygons.extend(geo['coordinates'] if geo['type']=='MultiPolygon' else [geo['coordinates']])
marine={'bounds':bounds,'landPolygons':polygons,'contours':contours,'terrain':terrain,'source':'UH HMRG / PacIOOS; Hawaiʻi Statewide GIS','sampleMeters':300,'depthUnits':'m'}
(root/'prints/data/hawaii-marine.json').write_text(json.dumps(marine,ensure_ascii=False,separators=(',',':')))
# Confirmed corrections: HBGN Maui official record (May 2018). Other names retain source orthography.
corrections={'Haiku':'Haʻikū','Paia':'Pāʻia','Lower Paia':'Lower Pāʻia','Kihei':'Kīhei','Maʻalaea':'Māʻalaea','Makena':'Mākena','Napili':'Nāpili','Keokea':'Kēōkea','Haliimaile':'Hāliʻimaile','Hamakuapoko':'Hāmākuapoko','Honokohau':'Honokōhau','Honokowai':'Honokōwai','Kaonoulu':'Kaʻonoʻulu','Kuau':'Kūʻau','Mala':'Māla','Paukukalo':'Paukūkalo','Ulupalakua':'ʻUlupalakua','Waikapu':'Waikapū'}
def name(t):
 n=t.get('name:haw') or corrections.get(t.get('name'),t.get('name',''))
 return unicodedata.normalize('NFC',n.replace('‘','ʻ'))
raw=json.loads((src/'maui-osm.json').read_text())
assert not raw.get('remark')
roads=[];labels=[]
for e in raw['elements']:
 t=e.get('tags',{})
 if e['type']=='way' and t.get('highway') and e.get('geometry'):
  roads.append({'kind':t['highway'],'name':name(t),'points':[[p['lon'],p['lat']] for p in e['geometry']]})
 if e['type']=='node' and t.get('place') and t.get('name'):
  labels.append({'name':name(t),'type':'district','pos':[e['lon'],e['lat']],'population':int(t.get('population','0')) if t.get('population','0').isdigit() else 0,'essential':name(t) in ['Kahului','Wailuku','Kīhei','Hāna','Lāhainā','Makawao','Pāʻia','Kula','Wailea','Kāʻanapali','Kapalua','Nāpili','Haʻikū','Mākena','Kēōkea','Keʻanae','Kahakuloa','Kīpahulu'],'priority':{'town':0,'city':0,'village':1,'hamlet':2}.get(t['place'],3)})
labels.extend(json.loads((root/'prints/data/maui-label-additions.json').read_text()))
labels.sort(key=lambda p:p['priority'])
data={'id':'maui','name':'Maui','subtitle':'MAUI · THE VALLEY ISLE','bounds':bounds,'center':[-156.4,20.75],'roads':roads,'labels':labels,'surfaces':[],'buildings':[],**marine,'attribution':'© OpenStreetMap contributors; UH HMRG / PacIOOS; Hawaiʻi Statewide GIS','detail':'street'}
data['bounds']=[-156.95,20.4,-155.85,21.14]
data['center']=[-156.4,20.77]
data['hachures']=json.loads((root/'prints/data/maui-relief.json').read_text())
data['parkAreas']=json.loads((root/'prints/data/maui-parks.json').read_text())
data['gazetteer']=json.loads((root/'prints/data/maui-gazetteer.json').read_text())
data['climate']=json.loads((root/'prints/data/maui-climate.json').read_text())
(root/'prints/data/maui.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
print(f'Maui: {len(roads)} roads, {len(labels)} place labels, {len(contours)} ocean contours, {len(terrain)} land contours')
