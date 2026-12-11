#!/usr/bin/env python3
import json,hashlib
from pathlib import Path
from shapely.geometry import shape,Point,box
from shapely.ops import unary_union
from shapely.prepared import prep
out=Path('output/prepared-demo-20261105');rows=json.loads((out/'package-candidates.json').read_text());boroughs=json.loads(Path('output/city-catalog-20261102/sources/nyc-boroughs.geojson').read_text());land=unary_union([shape(f['geometry']) for f in boroughs['features']]);results={}
for row in rows:
 p=json.loads(Path(row['url'].lstrip('/')).read_text());bounds=box(*p['bounds'])
 r={'sha256':row['sha256'],'bounds':p['bounds'],'coverageAreaDegrees2':bounds.area,'roadNodes':sum(e['type']=='node' for e in p['roads']['elements']),'labels':len(p['labels']),'facts':len(p['facts'])}
 if row['slug'] in ['manhattan','queens','brooklyn']:
  boundary=prep(shape(p['boundary']['geometry']));nodes=[e for e in p['roads']['elements'] if e['type']=='node'];r['roadNodesOutsideBorough']=sum(not boundary.covers(Point(e['lon'],e['lat'])) for e in nodes);assert r['roadNodesOutsideBorough']==0
  r['labelsOutsideBorough']=sum(not boundary.covers(Point(*e['pos'])) for e in p['labels']);assert r['labelsOutsideBorough']==0
  coast=shape(p['coastline']['geometry']);r['coastlineValid']=coast.is_valid;r['coastlineAreaFraction']=coast.area/bounds.area
  waterSurfaces=[coast]
  for surface in p['world']['surfaces']:
   if surface.get('kind')=='water':
    g=shape({'type':'Polygon','coordinates':surface['rings']})
    if g.is_valid:waterSurfaces.append(g)
  r['allWaterVsDcpLandDisagreementFraction']=unary_union(waterSurfaces).intersection(bounds).symmetric_difference(bounds.difference(land)).area/bounds.area
  expected=bounds.difference(land);r['waterVsDcpLandDisagreementFraction']=coast.symmetric_difference(expected).area/bounds.area
  assert r['waterVsDcpLandDisagreementFraction']<.06,(row['slug'],r)
 if row['slug']!='miami':
  raw=json.loads((out/'sources'/f"{row['slug']}-osm.json").read_text());elements={f"{e['type']}/{e['id']}":e for e in raw['elements']}
  r['unsourcedNames']=sum(not any(elements.get(i,{}).get('tags',{}).get('name','')[:120]==l['name'] for i in l['sourceIds']) for l in p['labels']);assert r['unsourcedNames']==0
  r['offSourceLabelAnchors']=0
  for l in p['labels']:
   points=[]
   for i in l['sourceIds']:
    e=elements[i]
    if e['type']=='node':points.append((e['lon'],e['lat']))
    points += [(g['lon'],g['lat']) for g in e.get('geometry',[])]
    points += [(g['lon'],g['lat']) for m in e.get('members',[]) for g in m.get('geometry',[])]
   if tuple(l['pos']) not in points:r['offSourceLabelAnchors']+=1
  assert r['offSourceLabelAnchors']==0
 results[row['slug']]=r
(out/'geographic-checks.json').write_text(json.dumps(results,indent=2)+'\n');print(json.dumps(results,indent=2))
