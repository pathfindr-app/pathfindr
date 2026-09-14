"""Fill Ibiza's existing ETOPO1 depth intervals with the Hawaii relief palette."""
from pathlib import Path
import json
import numpy as np,contourpy
from shapely.geometry import Polygon,box,mapping
from shapely.ops import unary_union
ROOT=Path(__file__).resolve().parent.parent
p=ROOT/'prints/data/ibiza.json';data=json.loads(p.read_text())
a=np.genfromtxt(ROOT/'output/ibiza/source/etopo.csv',delimiter=',',skip_header=2)
xs=np.unique(a[:,1]);ys=np.unique(a[:,0]);z=a[:,2].reshape(len(ys),len(xs))
gen=contourpy.contour_generator(x=xs,y=ys,z=z,fill_type='OuterOffset')
land=unary_union([Polygon(r[0],r[1:]).buffer(0) for r in data['landPolygons']])
water=box(xs.min(),ys.min(),xs.max(),ys.max()).difference(land)
def polygons(g):
 if g.is_empty:return []
 if g.geom_type=='Polygon':return [g]
 return [p for c in getattr(g,'geoms',[]) for p in polygons(c)]
levels=[0,25,50,100,200,12000];bands=[];geoms=[]
for i,(low,high) in enumerate(zip(levels,levels[1:])):
 points,offsets=gen.filled(-high,-low);parts=[];shapes=[]
 for pts,off in zip(points,offsets):
  rings=[pts[off[j]:off[j+1]] for j in range(len(off)-1)]
  for g in polygons(Polygon(rings[0],rings[1:]).buffer(0).intersection(water)):
   if g.area<1e-9:continue
   shapes.append(g)
   parts.append([[[round(x,7),round(y,7)] for x,y in ring] for ring in mapping(g)['coordinates']])
 merged=unary_union(shapes);assert merged.intersection(land).area<1e-10
 for prior in geoms:assert merged.intersection(prior).area<1e-10
 geoms.append(merged)
 bands.append(dict(kind='ocean',index=i,min=low,max=high,polygons=parts))
data['reliefBands']=bands
data['reliefLegend']=[['ocean',450,'Profundidad · m',['≥200',100,50,25,0]]]
data['reliefSource']=dict(source='NOAA ETOPO1 / PacIOOS',units='m',method='disjoint filled contour intervals, clipped to OSM water; same grid as printed depth contours',grid='etopo.csv')
p.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
print('Verified five non-overlapping ocean bands:',[len(b['polygons']) for b in bands])
