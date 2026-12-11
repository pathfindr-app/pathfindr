#!/usr/bin/env python3
"""Fetch ONE bounded preparation extract, never called from a visitor's browser.
For bulk catalog work use regional OSM extracts; do not run thousands of public Overpass jobs.
"""
import argparse,json,time,urllib.request,subprocess
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('spec',type=Path);p.add_argument('--endpoint',choices=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'],default='https://overpass-api.de/api/interpreter');a=p.parse_args();s=json.loads(a.spec.read_text());out=Path(s['rawPath'])
if out.exists():
    data=json.loads(out.read_text())
    if data.get('elements') and not data.get('remark'): print('Using saved extract:',out);raise SystemExit(0)
w,south,e,n=s['bounds']; bbox=f'{south},{w},{n},{e}'
query=f'[out:json][timeout:90];(way[highway]({bbox});way[building]({bbox});nwr[natural~"^(water|bay|strait|wood|coastline)$"]({bbox});nwr[landuse~"^(forest|grass|meadow|reservoir)$"]({bbox});nwr[leisure~"^(park|garden|golf_course)$"]({bbox});way[waterway]({bbox});node[place]({bbox});node[natural=tree]({bbox}););out geom;'
from urllib.parse import urlencode
req=urllib.request.Request(a.endpoint,data=urlencode({'data':query}).encode(),headers={'User-Agent':'Pathfindr-offline-catalog/1.0','Content-Type':'application/x-www-form-urlencoded'})
raw=subprocess.run(['curl','--fail','--silent','--show-error','--max-time','110','--data-urlencode','data='+query,req.full_url],check=True,capture_output=True).stdout
data=json.loads(raw)
if data.get('remark') or not data.get('elements') or not data.get('osm3s',{}).get('timestamp_osm_base'): raise ValueError('Incomplete extract; not saved')
out.parent.mkdir(parents=True,exist_ok=True);out.write_bytes(raw)
out.with_suffix('.request.json').write_text(json.dumps({'url':req.full_url,'query':query,'retrievedAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())},indent=2)+'\n')
print('Saved',out,len(raw),'bytes',len(data['elements']),'elements')
