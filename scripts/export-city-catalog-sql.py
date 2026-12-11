#!/usr/bin/env python3
"""Generate a reviewable Supabase seed transaction. Does NOT connect to any database."""
import argparse,json,sqlite3
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--database',type=Path,default=Path('output/city-catalog-20261102/catalog.sqlite'));p.add_argument('--output',type=Path,default=Path('output/city-catalog-20261102/catalog-seed.sql'));a=p.parse_args()
def quote(x): return 'NULL' if x is None else "'"+str(x).replace("'","''")+"'"
db=sqlite3.connect('file:'+str(a.database)+'?mode=ro',uri=True)
with a.output.open('w') as out:
 out.write('-- Generated local seed; not executed. Requires migration 023.\nBEGIN;\nSET CONSTRAINTS ALL DEFERRED;\n')
 for raw, in db.execute('SELECT record_json FROM places ORDER BY id'):
  r=json.loads(raw);source=json.dumps({'url':r['sourceUrl'],'modified':r['sourceModified'],'featureCode':r['sourceFeatureCode'],'populationYear':None,'license':'CC BY 4.0','provider':'GeoNames'},ensure_ascii=False)
  vals=[r['id'],r['parentId'],r['kind'],r['name'],r['countryCode'],r['regionCode'],r['lat'],r['lng'],r['population'],None,source,raw]
  out.write('INSERT INTO public.catalog_places (id,parent_id,kind,name,country_code,region_code,lat,lng,population,population_year,source,metadata) VALUES ('+','.join(map(quote,vals))+') ON CONFLICT(id) DO UPDATE SET parent_id=EXCLUDED.parent_id,name=EXCLUDED.name,population=EXCLUDED.population,source=EXCLUDED.source,metadata=EXCLUDED.metadata;\n')
  out.write('INSERT INTO public.city_package_jobs(place_id,priority) VALUES('+quote(r['id'])+','+str(r['selection']['priority'])+') ON CONFLICT(place_id) DO NOTHING;\n')
 out.write('COMMIT;\n')
print('Wrote local import transaction:',a.output)
