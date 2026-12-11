"""Extend Maui ocean layers using an aligned HMRG strip; preserve land and map layout."""
import json,hashlib
from pathlib import Path
import numpy as np
import contourpy
from shapely.geometry import Polygon,LineString,box,mapping
from shapely.ops import unary_union,linemerge
ROOT=Path(__file__).resolve().parents[1]
DIR=ROOT/'output/bathymetry-fix-2026-10-06'
GRID=DIR/'maui-south.csv'
URL='https://pae-paha.pacioos.hawaii.edu/erddap/griddap/hmrg_bathytopo_50m_mhi.csv?z[(19.998):6:(20.25)][(-157.1):6:(-155.702)]'
a=np.genfromtxt(GRID,delimiter=',',skip_header=2)
xs=np.unique(a[:,1]);ys=np.unique(a[:,0]);z=np.ma.masked_invalid(a[:,2].reshape(len(ys),len(xs)))
assert abs(ys[-1]-20.25)<1e-8
assert np.isfinite(a[:,2]).mean()>.99
p=ROOT/'prints/data/maui.json';data=json.loads(p.read_text())
# Always rebuild from the pre-change snapshot, making this operation idempotent.
old=json.loads((DIR/'maui-before.json').read_text())
land=unary_union([Polygon(r[0],r[1:]).buffer(0) for r in old['landPolygons']])
water=box(float(xs.min()),float(ys.min()),float(xs.max()),20.25).difference(land)
gen=contourpy.contour_generator(x=xs,y=ys,z=z,fill_type='OuterOffset')
def parts(g,kind):
 if g.is_empty:return []
 if g.geom_type==kind:return [g]
 return [p for child in getattr(g,'geoms',[]) for p in parts(child,kind)]
contours=[]
for depth in sorted({c['depth'] for c in old['contours']}):
 lines=[LineString(c['points']) for c in old['contours'] if c['depth']==depth]
 for points in gen.lines(-depth):
  for line in parts(LineString(points).intersection(water).simplify(.00015),'LineString'):
   if len(line.coords)>2 and line.length>.001:lines.append(LineString([[round(x,6),round(y,6)] for x,y in line.coords]))
 combined=unary_union(lines)
 if combined.geom_type=='MultiLineString':combined=linemerge(combined)
 for line in parts(combined,'LineString'):
  contours.append({'depth':depth,'points':[[round(x,6),round(y,6)] for x,y in line.coords]})
bands=[]
for band in [b for b in old['reliefBands'] if b['kind']=='ocean']:
 low,high=band['min'],band['max'];points,offsets=gen.filled(-high,-low)
 polys=[Polygon(r[0],r[1:]).buffer(0) for r in band['polygons']]
 for pts,off in zip(points,offsets):
  rings=[pts[off[i]:off[i+1]] for i in range(len(off)-1)]
  g=Polygon(rings[0],rings[1:]).buffer(0).intersection(water).simplify(.00016,preserve_topology=True)
  polys.extend(parts(g,'Polygon'))
 merged=unary_union(polys)
 bands.append({**band,'polygons':[[[[round(x,6),round(y,6)] for x,y in r] for r in mapping(g)['coordinates']] for g in parts(merged,'Polygon') if g.area>=1e-7]})
data['contours']=contours;data['reliefBands']=[b for b in old['reliefBands'] if b['kind']=='land']+bands
data['oceanSource']={**old['oceanSource'],'southExtension':{'url':URL,'grid':GRID.name,'sha256':hashlib.sha256(GRID.read_bytes()).hexdigest(),'bounds':[float(xs.min()),float(ys.min()),float(xs.max()),float(ys.max())]},'bounds':[-157.1,float(ys.min()),-155.702,old['oceanSource']['bounds'][3]]}
assert data['landPolygons']==old['landPolygons'] and data['terrain']==old['terrain'] and data['bounds']==old['bounds']
p.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False))
print('Southern ocean coverage:',data['oceanSource']['bounds'],len(contours),'contours')
