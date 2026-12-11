#!/usr/bin/env python3
"""Derive label anchors from source polygon interiors; never estimate coordinates."""
import json,sys
from shapely.geometry import Polygon
raw=json.load(open(sys.argv[1])); anchors={}
for e in raw['elements']:
 t=e.get('tags',{})
 if not (t.get('name') or t.get('name:en')) or t.get('highway'):continue
 if not (t.get('place') or t.get('natural') in ('water','bay','strait') or t.get('leisure') in ('park','garden','golf_course')):continue
 rings=[]
 if e.get('geometry'):rings=[e['geometry']]
 elif e.get('members'):rings=[m['geometry'] for m in e['members'] if m.get('role')!='inner' and m.get('geometry')]
 polygons=[]
 for r in rings:
  if len(r)<4 or r[0]!=r[-1]:continue
  p=Polygon([(v['lon'],v['lat']) for v in r])
  if p.is_valid and not p.is_empty:polygons.append(p)
 if polygons:
  p=max(polygons,key=lambda p:p.area);q=p.representative_point();anchors[e['type']+'/'+str(e['id'])]={'lon':q.x,'lat':q.y,'method':'Shapely representative_point within verified source polygon'}
json.dump(anchors,open(sys.argv[2],'w'))
