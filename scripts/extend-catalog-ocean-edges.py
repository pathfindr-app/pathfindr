"""Extend source-derived ocean layers at six atlas grid edges, without reframing maps.

Use the original grid stride and phase. Preserve land, labels, terrain and bounds.
The saved baselines and downloaded strips make this operation reproducible/idempotent.
"""
import hashlib,json,urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
import contourpy
from shapely.geometry import Polygon,LineString,box,mapping
from shapely.ops import unary_union,linemerge
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'output/catalog-edge-fix-2026-10-06'
OUT.mkdir(parents=True,exist_ok=True)
IDS=['oahu','kauai','hawaii','lanai','niihau','kahoolawe']
BASE='https://pae-paha.pacioos.hawaii.edu/erddap/griddap/hmrg_bathytopo_50m_mhi.csv?'
def parts(g,kind):
 if g.is_empty:return []
 if g.geom_type==kind:return [g]
 return [p for child in getattr(g,'geoms',[]) for p in parts(child,kind)]
def get_strip(spec):
 grid=OUT/spec['file']
 if not grid.exists():
  with urllib.request.urlopen(spec['url'],timeout=120) as response:grid.write_bytes(response.read())
 a=np.genfromtxt(grid,delimiter=',',skip_header=2)
 xs=np.unique(a[:,1]);ys=np.unique(a[:,0]);z=np.ma.masked_invalid(a[:,2].reshape(len(ys),len(xs)))
 # Preserve isolated source nodata cells as masks; never fill them with zero.
 assert np.isfinite(a[:,2]).mean()>.99,f"Insufficient ocean data: {grid}"
 spec['missingCells']=int((~np.isfinite(a[:,2])).sum())
 assert np.allclose([xs.min(),ys.min(),xs.max(),ys.max()],spec['bounds'],atol=1e-8,rtol=0),grid
 spec['sha256']=hashlib.sha256(grid.read_bytes()).hexdigest()
 return spec,xs,ys,z
old={};requests=[]
for id in IDS:
 target=ROOT/f'prints/data/{id}.json';baseline=OUT/f'{id}-before.json'
 if not baseline.exists():baseline.write_bytes(target.read_bytes())
 old[id]=json.loads(baseline.read_text())
 polys=[Polygon(r[0],r[1:]).buffer(0) for b in old[id]['reliefBands'] if b['kind']=='ocean' for r in b['polygons']]
 w,s,e,n=unary_union(polys).bounds
 stride=6 if id=='hawaii' else 3
 for side,x1,x2 in [('west',round(w-.015,6),w),('east',e,round(e+.015,6))]:
  requests.append({'id':id,'side':side,'file':f'{id}-{side}.csv','bounds':[x1,s,x2,n],'stride':stride,'url':BASE+f'z[({s}):{stride}:({n})][({x1}):{stride}:({x2})]'})
with ThreadPoolExecutor(max_workers=6) as pool:strips=list(pool.map(get_strip,requests))
report=[]
for id in IDS:
 data=old[id];land=unary_union([Polygon(r[0],r[1:]).buffer(0) for r in data['landPolygons']])
 layers=[];metadata=[]
 for spec,xs,ys,z in strips:
  if spec['id']!=id:continue
  layers.append((contourpy.contour_generator(x=xs,y=ys,z=z,fill_type='OuterOffset'),box(*spec['bounds']).difference(land)))
  metadata.append(spec)
 contours=[]
 for depth in sorted({c['depth'] for c in data['contours']}):
  lines=[LineString(c['points']) for c in data['contours'] if c['depth']==depth]
  for gen,water in layers:
   for pts in gen.lines(-depth):
    for line in parts(LineString(pts).intersection(water).simplify(.00012),'LineString'):
     if line.length>.0001:lines.append(LineString([[round(x,6),round(y,6)] for x,y in line.coords]))
  merged=unary_union(lines)
  if merged.geom_type=='MultiLineString':merged=linemerge(merged)
  contours.extend({'depth':depth,'points':[[round(x,6),round(y,6)] for x,y in line.coords]} for line in parts(merged,'LineString'))
 bands=[]
 for band in [b for b in data['reliefBands'] if b['kind']=='ocean']:
  polys=[Polygon(r[0],r[1:]).buffer(0) for r in band['polygons']]
  for gen,water in layers:
   points,offsets=gen.filled(-band['max'],-band['min'])
   for pts,off in zip(points,offsets):
    rings=[pts[off[i]:off[i+1]] for i in range(len(off)-1)]
    g=Polygon(rings[0],rings[1:]).buffer(0).intersection(water).simplify(.00016,preserve_topology=True)
    polys.extend(parts(g,'Polygon'))
  bands.append({**band,'polygons':[[[[round(x,6),round(y,6)] for x,y in r] for r in mapping(g)['coordinates']] for g in parts(unary_union(polys),'Polygon') if g.area>=1e-7]})
 bounds=[metadata[0]['bounds'][0],metadata[0]['bounds'][1],metadata[1]['bounds'][2],metadata[0]['bounds'][3]]
 updated={**data,'contours':contours,'reliefBands':[b for b in data['reliefBands'] if b['kind']=='land']+bands,'oceanSource':{**data.get('oceanSource',{}),'source':'UH HMRG / PacIOOS Main Hawaiian Islands 50m synthesis','bounds':bounds,'edgeExtensions':metadata,'sampleMeters':150 if id!='hawaii' else 300}}
 for key in data:
  if key not in ['contours','reliefBands','oceanSource']:assert updated[key]==data[key],key
 target=ROOT/f'prints/data/{id}.json';target.write_text(json.dumps(updated,ensure_ascii=False,separators=(',',':'),allow_nan=False))
 report.append({'id':id,'sourceBounds':bounds,'contoursBefore':len(data['contours']),'contoursAfter':len(contours),'baselineSha256':hashlib.sha256((OUT/f'{id}-before.json').read_bytes()).hexdigest(),'outputSha256':hashlib.sha256(target.read_bytes()).hexdigest(),'extensions':metadata})
 print(id,bounds,'ocean edges extended',flush=True)
(OUT/'source-manifest.json').write_text(json.dumps(report,indent=2)+'\n')
