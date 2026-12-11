#!/usr/bin/env python3
"""Cut reproducible game scenes from a regional OSM PBF, without Overpass.
Requires osmium and shapely. The geographic source and clip extent are retained.
"""
import argparse,json,hashlib,math
from pathlib import Path
import osmium
from shapely.geometry import LineString,Point,box,mapping
from shapely.ops import unary_union,polygonize
p=argparse.ArgumentParser();p.add_argument('pbf',type=Path);p.add_argument('scenes',type=Path);p.add_argument('--output',type=Path,required=True);a=p.parse_args();scenes=json.loads(a.scenes.read_text());a.output.mkdir(parents=True,exist_ok=True)
for s in scenes:s['elements']=[];s['coast']=[];s['area']=box(*s['bounds'])
class Extract(osmium.SimpleHandler):
 def way(self,w):
  t=dict(w.tags)
  if not (t.get('highway') or t.get('natural') in ['water','coastline'] or t.get('waterway')=='riverbank' or t.get('leisure') in ['park','garden','nature_reserve','recreation_ground'] or t.get('landuse') in ['forest','grass','recreation_ground','village_green']):return
  try:coords=[(n.lon,n.lat) for n in w.nodes]
  except osmium.InvalidLocationError:return
  if len(coords)<2:return
  west=min(c[0] for c in coords);east=max(c[0] for c in coords);south=min(c[1] for c in coords);north=max(c[1] for c in coords)
  for s in scenes:
   b=s['bounds']
   if west>b[2] or east<b[0] or south>b[3] or north<b[1]:continue
   e={'type':'way','id':w.id,'nodes':[n.ref for n in w.nodes],'geometry':[{'lon':x,'lat':y} for x,y in coords],'tags':t}
   s['elements'].append(e)
   if t.get('natural')=='coastline':s['coast'].append(coords)
 def area(self,area):
  t=dict(area.tags)
  if area.from_way() or not (t.get('natural')=='water' or t.get('waterway')=='riverbank' or t.get('leisure') in ['park','garden','nature_reserve','recreation_ground'] or t.get('landuse') in ['forest','grass','recreation_ground','village_green']):return
  members=[]
  for outer in area.outer_rings():
   members.append({'type':'way','role':'outer','ref':0,'geometry':[{'lon':n.lon,'lat':n.lat} for n in outer]})
   for inner in area.inner_rings(outer):members.append({'type':'way','role':'inner','ref':0,'geometry':[{'lon':n.lon,'lat':n.lat} for n in inner]})
  for s in scenes:
   if any(LineString([(p['lon'],p['lat']) for p in m['geometry']]).envelope.intersects(s['area']) for m in members):s['elements'].append({'type':'relation','id':area.orig_id(),'tags':t,'members':members})
reader=osmium.io.Reader(str(a.pbf));header=reader.header();timestamp=header.get('osmosis_replication_timestamp') or header.get('timestamp');reader.close()
if not timestamp:raise ValueError('PBF has no source timestamp')
Extract().apply_file(str(a.pbf),locations=True,idx='flex_mem')
source={'url':scenes[0]['sourceUrl'],'sha256':hashlib.sha256(a.pbf.read_bytes()).hexdigest(),'timestamp':timestamp,'extractorSha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}
for s in scenes:
 raw={'version':0.6,'generator':'Pathfindr regional PBF extraction','osm3s':{'timestamp_osm_base':timestamp},'source':source,'elements':s['elements']}
 (a.output/(s['slug']+'-osm.json')).write_text(json.dumps(raw,separators=(',',':')))
 if s['coast']:
  lines=[];segments=[]
  for coords in s['coast']:
   clipped=LineString(coords).intersection(s['area'])
   if not clipped.is_empty:lines.append(clipped)
   for v,w in zip(coords,coords[1:]):
    if v!=w:segments.append((LineString([v,w]),v,w))
  faces=list(polygonize(unary_union([s['area'].boundary,*lines])));water=[]
  for f in faces:
   q=f.representative_point();_,v,w=min(segments,key=lambda segment:segment[0].distance(q))
   if (w[0]-v[0])*(q.y-v[1])-(w[1]-v[1])*(q.x-v[0])<0:water.append(f)
  coast=unary_union(water)
  if not coast.is_valid or coast.is_empty:raise ValueError('Coast polygonization failed '+s['slug'])
  (a.output/(s['slug']+'-water.json')).write_text(json.dumps({'type':'Feature','properties':{'source':source,'method':'OSM coastline land-left/water-right polygonization at coverage boundary'},'geometry':mapping(coast)},separators=(',',':')))
 print(s['slug'],len(s['elements']),'source elements',len(s['coast']),'coastline ways')
