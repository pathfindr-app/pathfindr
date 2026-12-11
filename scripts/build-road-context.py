import json,math,hashlib
from pathlib import Path
from shapely.geometry import LineString,shape,mapping,box
from shapely.ops import transform
out=Path('output/play-refinements-20261105');release=json.loads(Path('output/prepared-demo-20261105/release-descriptor.json').read_text());allowed=set('motorway motorway_link trunk trunk_link primary primary_link secondary secondary_link tertiary tertiary_link residential service unclassified living_street pedestrian'.split())
for entry in release['entries']:
 slug=entry['slug'];pack=json.loads(Path(entry['url'].lstrip('/')).read_text());rawpath=out/'sources'/f'{slug}-osm.json';raw=json.loads(rawpath.read_text());lat=entry['location']['lat'];lng=entry['location']['lng'];sx=111320*math.cos(math.radians(lat));sy=111320;radius=7000;core=set()
 for w in pack['roads']['elements']:
  if w['type']=='way':
   for a,b in zip(w['nodes'],w['nodes'][1:]):core.add(tuple(sorted([a,b],key=str)))
 segments=[];sources=set();water=[]
 for e in raw['elements']:
  tags=e.get('tags',{});geom=e.get('geometry');ids=e.get('nodes',[])
  if e['type']=='way' and tags.get('highway') in allowed and tags.get('access')!='private' and geom and len(ids)==len(geom):
   # Keep original source vertices and connectivity. Simplify only uninterrupted context runs.
   run=[]
   def flush():
    if len(run)<2:return
    points=list(LineString([((p[0]-lng)*sx,(p[1]-lat)*sy) for p in run]).simplify(1.5).coords)
    for a,b in zip(points,points[1:]):segments.append([[round(lng+a[0]/sx,7),round(lat+a[1]/sy,7)],[round(lng+b[0]/sx,7),round(lat+b[1]/sy,7)]])
   for i in range(1,len(geom)):
    a,b=geom[i-1],geom[i];p=[a['lon'],a['lat']];q=[b['lon'],b['lat']]
    use=all(math.hypot((v[0]-lng)*sx,(v[1]-lat)*sy)<=radius for v in [p,q]) and tuple(sorted([ids[i-1],ids[i]],key=str)) not in core
    if use:
     if not run:run.append(p)
     run.append(q);sources.add(e['id'])
    else:flush();run=[]
   flush()
 # Keep source water relations before way records so converter caps do not omit them.
 water=[e for e in raw['elements'] if e.get('tags',{}).get('natural')=='water' or e.get('tags',{}).get('waterway')=='riverbank'];water.sort(key=lambda e:0 if e['type']=='relation' else 1)
 dx=radius/sx;dy=radius/sy
 result={'schemaVersion':1,'center':[lng,lat],'radiusMeters':radius,'simplificationMeters':1.5,'cameraBounds':[[lng-dx*.4,lat-dy*.4],[lng+dx*.4,lat+dy*.4]],'coverageBounds':[lng-dx,lat-dy,lng+dx,lat+dy],'segments':segments,'source':raw['source'],'sourceWayCount':len(sources),'sourceWaysSha256':hashlib.sha256(json.dumps(sorted(sources)).encode()).hexdigest()}
 (out/'sources'/f'{slug}-context.json').write_text(json.dumps(result,separators=(',',':')))
 (out/'sources'/f'{slug}-context-water.json').write_text(json.dumps({'elements':water},separators=(',',':')))
 print(slug,len(segments),'context segments',len(sources),'ways',flush=True)
