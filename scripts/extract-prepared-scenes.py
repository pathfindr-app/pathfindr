#!/usr/bin/env python3
"""Cut reproducible game scenes from a regional OSM PBF, without Overpass.
Requires osmium and shapely. The geographic source and clip extent are retained.
"""
import argparse,json,hashlib,math
from pathlib import Path
import osmium
from shapely.geometry import LineString,Point,Polygon,box,mapping
from shapely.ops import unary_union,polygonize
from shapely import set_precision
from shapely.strtree import STRtree
from shapely.prepared import prep
p=argparse.ArgumentParser();p.add_argument('pbf',type=Path);p.add_argument('scenes',type=Path);p.add_argument('--output',type=Path,required=True);p.add_argument('--source-record',type=Path);a=p.parse_args();scenes=json.loads(a.scenes.read_text());a.output.mkdir(parents=True,exist_ok=True)
for s in scenes:s['elements']=[];s['coast']=[];s['area']=box(*s['bounds'])
class Extract(osmium.SimpleHandler):
 def node(self,n):
  t=dict(n.tags)
  if not any(k in t for k in ['place','natural','amenity','historic','tourism']):return
  for s in scenes:
   if s['bounds'][0]<=n.location.lon<=s['bounds'][2] and s['bounds'][1]<=n.location.lat<=s['bounds'][3]:s['elements'].append({'type':'node','id':n.id,'lon':n.location.lon,'lat':n.location.lat,'tags':t})
 def way(self,w):
  t=dict(w.tags)
  if not any(k in t for k in ['highway','building','natural','landuse','leisure','waterway','amenity','historic','tourism','man_made']):return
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
  if area.from_way() or not any(k in t for k in ['natural','landuse','leisure','waterway']):return
  members=[]
  for outer in area.outer_rings():
   members.append({'type':'way','role':'outer','ref':0,'geometry':[{'lon':n.lon,'lat':n.lat} for n in outer]})
   for inner in area.inner_rings(outer):members.append({'type':'way','role':'inner','ref':0,'geometry':[{'lon':n.lon,'lat':n.lat} for n in inner]})
  envelopes=[]
  for m in members:
   points=m['geometry']
   if len(points)>1:envelopes.append((min(p['lon'] for p in points),min(p['lat'] for p in points),max(p['lon'] for p in points),max(p['lat'] for p in points)))
  for s in scenes:
   b=s['bounds']
   if any(w<=b[2] and e>=b[0] and south<=b[3] and north>=b[1] for w,south,e,north in envelopes):s['elements'].append({'type':'relation','id':area.orig_id(),'tags':t,'members':members})
reader=osmium.io.Reader(str(a.pbf));header=reader.header();timestamp=header.get('osmosis_replication_timestamp') or header.get('timestamp');reader.close()
if not timestamp:raise ValueError('PBF has no source timestamp')
Extract().apply_file(str(a.pbf),locations=True,idx='flex_mem')
source={'url':scenes[0]['sourceUrl'],'sha256':hashlib.sha256(a.pbf.read_bytes()).hexdigest(),'timestamp':timestamp,'extractorSha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}
if a.source_record:source['regionalParents']=json.loads(a.source_record.read_text())
for s in scenes:
 raw={'version':0.6,'generator':'Pathfindr regional PBF extraction','osm3s':{'timestamp_osm_base':timestamp},'source':source,'elements':s['elements']}
 (a.output/(s['slug']+'-osm.json')).write_text(json.dumps(raw,separators=(',',':')))
for s in scenes:
 if s['coast']:
  lines=[];segments=[]
  for coords in s['coast']:
   clipped=LineString(coords).intersection(s['area'])
   if not clipped.is_empty:lines.append(clipped)
   for v,w in zip(coords,coords[1:]):
    if v!=w:segments.append((LineString([v,w]),v,w))
  # Snap sub-millimetre clipping noise, then classify the shared coastline edge.
  # A face's representative point can be nearer an unrelated bend outside it.
  faces=list(polygonize(unary_union([set_precision(g,1e-9) for g in [s['area'].boundary,*lines]])));water=[];ambiguous=False
  tree=STRtree(faces);prepared=[prep(f) for f in faces];votes=[[0,0] for _ in faces]
  for _,v,w in segments:
   dx=w[0]-v[0];dy=w[1]-v[1];length=math.hypot(dx,dy);mx=(v[0]+w[0])/2;my=(v[1]+w[1])/2
   if not s['area'].contains(Point(mx,my)):continue
   epsilon=1e-7
   r=Point(mx+dy/length*epsilon,my-dx/length*epsilon);l=Point(mx-dy/length*epsilon,my+dx/length*epsilon)
   right={int(i) for i in tree.query(r) if prepared[i].covers(r)};left={int(i) for i in tree.query(l) if prepared[i].covers(l)}
   for i in right-left:votes[i][0]+=1
   for i in left-right:votes[i][1]+=1
  for f,(right,left) in zip(faces,votes):
   if right and not left:water.append(f)
   elif right and left or not right and not left:ambiguous=True
  coast=unary_union(water)
  decks=[]
  for e in s['elements']:
   if e.get('tags',{}).get('man_made') not in ['pier','breakwater','groyne'] or len(e.get('geometry',[]))<4:continue
   coords=[(p['lon'],p['lat']) for p in e['geometry']]
   if coords[0]!=coords[-1]:continue
   deck=Polygon(coords)
   if deck.is_valid:decks.append(deck)
  if decks:coast=coast.difference(unary_union(decks))
  if ambiguous or not coast.is_valid or coast.is_empty:
   (a.output/(s['slug']+'-coast-error.json')).write_text(json.dumps({'error':'Coast polygonization failed; requires source review'}))
   print(s['slug'],'needs coastline review');continue
  (a.output/(s['slug']+'-water.json')).write_text(json.dumps({'type':'Feature','properties':{'source':source,'method':'OSM coastline land-left/water-right polygonization at coverage boundary; closed sourced pier decks excluded from visible water'},'geometry':mapping(coast)},separators=(',',':')))
 print(s['slug'],len(s['elements']),'source elements',len(s['coast']),'coastline ways')
