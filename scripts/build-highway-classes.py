import json,math,hashlib
from pathlib import Path
from shapely.geometry import LineString,shape,mapping,box
from shapely.ops import transform
out=Path('output/play-refinements-20261105');release=json.loads(Path('output/play-refinements-20261105/release-descriptor.json').read_text());styles={};reviews=[];allowed=set('motorway motorway_link trunk trunk_link primary primary_link secondary secondary_link tertiary tertiary_link residential service unclassified living_street pedestrian'.split())
for entry in release['entries']:
 slug=entry['slug'];pack=json.loads(Path(entry['url'].lstrip('/')).read_text());rawpath=out/'sources'/f'{slug}-osm.json';raw=json.loads(rawpath.read_text());lat=entry['location']['lat'];lng=entry['location']['lng'];sx=111320*math.cos(math.radians(lat));sy=111320;radius=7000;core=set()
 for w in pack['roads']['elements']:
  if w['type']=='way':
   for a,b in zip(w['nodes'],w['nodes'][1:]):core.add(tuple(sorted([a,b],key=str)))
 segments=[];classes=[];sources=set();water=[]
 for e in raw['elements']:
  tags=e.get('tags',{});geom=e.get('geometry');ids=e.get('nodes',[])
  if e['type']=='way' and tags.get('highway') in allowed and tags.get('access')!='private' and geom and len(ids)==len(geom):
   # Keep original source vertices and connectivity. Simplify only uninterrupted context runs.
   run=[]
   def flush():
    if len(run)<2:return
    points=list(LineString([((p[0]-lng)*sx,(p[1]-lat)*sy) for p in run]).simplify(1.5).coords)
    for a,b in zip(points,points[1:]):
     classes.append(tags.get('highway') in ['motorway','trunk'] or tags.get('highway','').endswith('_link'));segments.append([[round(lng+a[0]/sx,7),round(lat+a[1]/sy,7)],[round(lng+b[0]/sx,7),round(lat+b[1]/sy,7)]])
   for i in range(1,len(geom)):
    a,b=geom[i-1],geom[i];p=[a['lon'],a['lat']];q=[b['lon'],b['lat']]
    use=all(math.hypot((v[0]-lng)*sx,(v[1]-lat)*sy)<=radius for v in [p,q]) and tuple(sorted([ids[i-1],ids[i]],key=str)) not in core
    if use:
     if not run:run.append(p)
     run.append(q);sources.add(e['id'])
    else:flush();run=[]
   flush()
 assert segments==pack['contextRoads']['segments'], 'Context ordering changed: '+slug
 styles[entry['placeId']+'@'+entry['version']]=[i for i,value in enumerate(classes) if value]
 reviews.append({'slug':slug,'package':entry['version'],'source':raw['source'],'segments':len(segments),'highwaySegments':sum(classes),'exactContextOrder':True})
 print(slug,len(segments),sum(classes),flush=True)
Path('data/highway-classes.js').write_text('window.PathfindrHighwayClasses='+json.dumps(styles,separators=(',',':'))+';\n')
Path('output/globe-trails-20261105/highway-classes-review.json').write_text(json.dumps(reviews,indent=2))
