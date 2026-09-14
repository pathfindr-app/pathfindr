import json,concurrent.futures
from urllib.request import urlopen
from pathlib import Path
ids=[232208128,333931213,341322348,796670862,1002697151]
def get(i):
 with urlopen(f'https://api.openstreetmap.org/api/0.6/way/{i}/full.json',timeout=20) as r:d=json.load(r)
 nodes={e['id']:[e['lon'],e['lat']] for e in d['elements'] if e['type']=='node'};way=next(e for e in d['elements'] if e['type']=='way')
 return {'name':way['tags']['name'],'points':[nodes[n]for n in way['nodes']],'source':f'https://www.openstreetmap.org/way/{i}'}
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:parks=list(pool.map(get,ids))
p=Path('prints/data/maui-parks.json');p.write_text(json.dumps(parks,ensure_ascii=False,separators=(',',':')))
p=Path('prints/data/maui.json');d=json.loads(p.read_text());d['parkAreas']=parks;p.write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')));print(len(parks),'park areas')
