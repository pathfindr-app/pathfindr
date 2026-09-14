"""Extend only Maui's ocean data northward; preserve all land, bounds and layout data."""
import json, urllib.request
from pathlib import Path
import numpy as np
import contourpy
from shapely.geometry import Polygon, LineString, box, mapping
from shapely.ops import unary_union
ROOT=Path(__file__).resolve().parents[1]
SRC=ROOT/'output/print-studio/hawaii-source'
old=np.genfromtxt(SRC/'maui-elevation.csv',delimiter=',',skip_header=2)
xs=np.unique(old[:,1]);ys=np.unique(old[:,0])
grid=SRC/'maui-elevation-north.csv'
url=f'https://pae-paha.pacioos.hawaii.edu/erddap/griddap/hmrg_bathytopo_50m_mhi.csv?z[({ys[-1]}):6:(21.60)][({xs[0]}):6:({xs[-1]})]'
if not grid.exists():
 with urllib.request.urlopen(url,timeout=120) as response:grid.write_bytes(response.read())
north=np.genfromtxt(grid,delimiter=',',skip_header=2)
assert np.array_equal(xs,np.unique(north[:,1]))
new=np.concatenate([old,north[north[:,0]>ys[-1]]])
ys=np.unique(new[:,0]);z=np.ma.masked_invalid(new[:,2].reshape(len(ys),len(xs)))
assert np.isfinite(north[:,2]).mean()>.99, 'Extension has insufficient source coverage'
# Retain source nodata masks; never interpolate or invent missing values.
p=ROOT/'prints/data/maui.json';data=json.loads(p.read_text())
land=unary_union([Polygon(r[0],r[1:]).buffer(0) for r in data['landPolygons']])
water=box(float(xs.min()),float(ys.min()),float(xs.max()),float(ys.max())).difference(land)
def parts(g,kind):
 if g.is_empty:return []
 if g.geom_type==kind:return [g]
 return [p for c in getattr(g,'geoms',[]) for p in parts(c,kind)]
gen=contourpy.contour_generator(x=xs,y=ys,z=z,fill_type='OuterOffset')
contours=[]
for level in sorted(set(c['depth'] for c in data['contours'])):
 for pts in gen.lines(-level):
  for line in parts(LineString(pts).intersection(water).simplify(.00015),'LineString'):
   if len(line.coords)>2 and line.length>.001:contours.append({'depth':level,'points':[[round(x,6),round(y,6)] for x,y in line.coords]})
bands=[]
levels=[0,100,500,1500,3000,12000]
for index,(low,high) in enumerate(zip(levels,levels[1:])):
 points,offsets=gen.filled(-high,-low);polys=[]
 for pts,off in zip(points,offsets):
  rings=[pts[off[i]:off[i+1]] for i in range(len(off)-1)]
  geom=Polygon(rings[0],rings[1:]).buffer(0).intersection(water).simplify(.00016,preserve_topology=True)
  for poly in parts(geom,'Polygon'):
   if poly.area>=.0000001:polys.append([[[round(x,6),round(y,6)] for x,y in ring] for ring in mapping(poly)['coordinates']])
 bands.append({'kind':'ocean','index':index,'min':low,'max':high,'polygons':polys})
data['contours']=contours
data['reliefBands']=[b for b in data['reliefBands'] if b['kind']=='land']+bands
data['oceanSource']={'url':url,'baseGrid':'maui-elevation.csv','extensionGrid':grid.name,'bounds':[float(xs.min()),float(ys.min()),float(xs.max()),float(ys.max())],'sampleMeters':300}
p.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False))
print('Extended ocean coverage:',data['oceanSource']['bounds'],len(contours),'contours')
