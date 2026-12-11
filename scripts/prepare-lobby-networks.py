"""Build small offline previews from OSM's map API, retaining source node topology."""
import xml.etree.ElementTree as E
import json,hashlib,math,pathlib
specs=[('paris','Paris',(2.344,48.852,2.359,48.861)),('san-francisco','San Francisco',(-122.423,37.770,-122.411,37.781))]
result=[];manifest=[]
for slug,name,bbox in specs:
 p=pathlib.Path('output/lobby-network/source')/(slug+'.osm');root=E.parse(p).getroot()
 nodes={e.get('id'):[float(e.get('lon')),float(e.get('lat'))] for e in root.findall('node')};edge_ids=[];seen=set();ways=set()
 for w in root.findall('way'):
  tags={t.get('k'):t.get('v') for t in w.findall('tag')}
  if tags.get('highway') not in {'primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','residential','unclassified','living_street','pedestrian','trunk','trunk_link'}:continue
  ids=[n.get('ref') for n in w.findall('nd')]
  for a,b in zip(ids,ids[1:]):
   if a not in nodes or b not in nodes:continue
   if not all(bbox[0]<=nodes[n][0]<=bbox[2] and bbox[1]<=nodes[n][1]<=bbox[3] for n in [a,b]):continue
   key=tuple(sorted([a,b]))
   if key in seen or a==b:continue
   seen.add(key);edge_ids.append([a,b]);ways.add(w.get('id'))
 ids=sorted(set(n for e in edge_ids for n in e));index={n:i for i,n in enumerate(ids)}
 result.append({'id':slug,'name':name,'bounds':bbox,'nodes':[nodes[n] for n in ids],'edges':[[index[a],index[b]] for a,b in edge_ids]})
 manifest.append({'id':slug,'name':name,'sourceUrl':'https://api.openstreetmap.org/api/0.6/map?bbox='+','.join(map(str,bbox)),'accessed':'2026-10-31','sourceSha256':hashlib.sha256(p.read_bytes()).hexdigest(),'osmBase':root.find('meta').get('osm_base') if root.find('meta') is not None else None,'nodeIds':ids,'wayIds':sorted(ways),'nodes':len(ids),'segments':len(edge_ids),'projection':'Web Mercator; equal x/y scale; north up','license':'© OpenStreetMap contributors, ODbL 1.0','filter':'named road classes; undirected preview topology, as in game; no traffic-direction claim','nameVerification':'addr:city tags in this source: Paris 395; San Francisco 559'})
pathlib.Path('engine/lobby-networks.js').write_text('/* Sourced offline street graphs; regenerate with scripts/prepare-lobby-networks.py. */\nwindow.PathfindrLobbyNetworks='+json.dumps(result,separators=(',',':'))+';\n')
pathlib.Path('engine/lobby-network-sources.json').write_text(json.dumps(manifest,indent=2))
print([(c['name'],len(c['nodes']),len(c['edges'])) for c in result])
