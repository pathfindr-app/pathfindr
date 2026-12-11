#!/usr/bin/env python3
"""Offline, repeatable GeoNames inventory. Never writes a remote database or approves maps."""
import argparse, collections, hashlib, json, sqlite3, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STATES = set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split())
BOROUGHS = {'5110266':'Bronx','5110302':'Brooklyn','5125771':'Manhattan','5133273':'Queens','5139568':'Staten Island'}
CITY_CODES = {'PPL','PPLA','PPLA2','PPLA3','PPLA4','PPLA5','PPLC','PPLG'}
CONTINENTS = dict(AF='Africa',AS='Asia',EU='Europe',NA='North America',SA='South America',OC='Oceania',AN='Antarctica')
def encoded(x): return json.dumps(x, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()
def sha(b): return hashlib.sha256(b).hexdigest()
def immutable(folder, stem, obj):
    b=encoded(obj); digest=sha(b); p=folder/f'{stem}.{digest}.json'
    if p.exists() and p.read_bytes()!=b: raise ValueError('Immutable collision')
    if not p.exists(): p.write_bytes(b)
    return {'path':p.relative_to(ROOT).as_posix(),'sha256':digest,'bytes':len(b)}
def build(src, dest, out):
    dest.mkdir(parents=True,exist_ok=True); out.mkdir(parents=True,exist_ok=True)
    raw=zipfile.ZipFile(src/'cities500.zip').read('cities500.txt').decode().splitlines()
    rows={r[0]:r for r in (s.split('\t') for s in raw)}
    countries={r[0]:r for r in (s.split('\t') for s in (src/'countryInfo.txt').read_text().splitlines() if s and not s.startswith('#'))}
    admins={r[0]:r[1] for r in (s.split('\t') for s in (src/'admin1CodesASCII.txt').read_text().splitlines())}
    # Population in countryInfo is a source snapshot, not a synchronized census vintage.
    top=sorted((r for r in countries.values() if r[0]!='US' and r[4]!='Kosovo'),key=lambda r:(-int(r[7]),r[0]))[:50]
    by_country=collections.defaultdict(list); by_state=collections.defaultdict(list)
    for r in rows.values():
        if r[7] not in CITY_CODES or r[0] in BOROUGHS or int(r[14])<=0: continue
        by_country[r[8]].append(r)
        if r[8]=='US' and r[10] in STATES: by_state[r[10]].append(r)
    rank=lambda r:(-int(r[14]),int(r[0]))
    for group in [by_country,by_state]:
        for values in group.values(): values.sort(key=rank)
    chosen={}; selections={}; deficits=[]
    for state in sorted(STATES):
        group=by_state[state][:50]
        if len(group)<50: deficits.append({'scope':'US-'+state,'requested':50,'available':len(group)})
        for i,r in enumerate(group): chosen[r[0]]=r; selections[r[0]]={'cohort':'us-state','rank':i+1,'priority':1 if i<2 else 2}
    for country in top:
        group=by_country[country[0]][:200]
        if len(group)<200: deficits.append({'scope':country[0],'requested':200,'available':len(group)})
        for i,r in enumerate(group): chosen[r[0]]=r; selections[r[0]]={'cohort':'international','rank':i+1,'priority':3}
    parents={}
    for line in zipfile.ZipFile(src/'hierarchy.zip').read('hierarchy.txt').decode().splitlines():
        parent,child,*_=line.split('\t')
        if parent in rows and child in rows and rows[child][7]=='PPLX': parents.setdefault(child,set()).add(parent)
    # Explicit borough parentage corroborated by NYC DCP borough dataset, not proximity.
    for child in BOROUGHS: parents[child]={'5128581'}
    district_links={}
    while True:
        additions={child:next(iter(ps)) for child,ps in parents.items() if child not in chosen and len(ps)==1 and next(iter(ps)) in chosen and rows[child][8]==chosen[next(iter(ps))][8]}
        if not additions: break
        for child,parent in additions.items():
            chosen[child]=rows[child];district_links[child]=parent
            selections[child]={'cohort':'district','priority':4,'rank':None}
    result=[]
    for gid,r in chosen.items():
        c=countries[r[8]]; name=BOROUGHS.get(gid,r[1]); region=admins.get(r[8]+'.'+r[10]); source='https://www.geonames.org/'+gid+'/'
        facts=[]
        def fact(key,text,url=source): facts.append({'key':key,'text':text,'sourceUrl':url,'sourceModified':r[18],'kind':'geographic','reviewStatus':'source-derived'})
        fact('country',f'{name} is in {c[4]}.')
        if region: fact('region',f'{name} is recorded in {region}.')
        fact('coordinates',f'The GeoNames reference point for {name} is {float(r[4]):.5f}°, {float(r[5]):.5f}° (latitude, longitude).')
        if int(r[14])>0: fact('population',f'GeoNames records a population of {int(r[14]):,} for {name}; its population year is not supplied in this extract.')
        if r[17]: fact('timezone',f'{name} uses the {r[17]} time zone.')
        if r[15]: fact('elevation',f'The recorded elevation of {name} is {r[15]} metres.')
        elif r[16] and r[16]!='-9999': fact('elevation',f'The terrain model estimates {r[16]} metres elevation at the reference point for {name}; this is not a citywide elevation.')
        if gid in district_links: fact('parent',f'{name} is catalogued as a district of {chosen[district_links[gid]][1]}.','https://data.cityofnewyork.us/City-Government/Borough-Boundaries/gthc-hcne' if gid in BOROUGHS else 'https://download.geonames.org/export/dump/hierarchy.zip')
        country_url='https://www.geonames.org/countries/'+r[8]+'/'
        if c[8] in CONTINENTS: fact('continent',f'GeoNames groups {c[4]}, the country containing {name}, in {CONTINENTS[c[8]]}.',country_url)
        if c[5]: fact('country-capital',f'The national capital listed for {c[4]}, where {name} is located, is {c[5]}.',country_url)
        if c[12]: fact('currency',f'The currency listed for {c[4]}, where {name} is located, is {c[12]} ({c[11]}).',country_url)
        if c[13]: fact('dial-code',f'{name} is in the international telephone numbering area +{c[13]} for {c[4]}.',country_url)
        if c[15]: fact('country-languages',f'The language codes listed for {c[4]}, where {name} is located, are {c[15]}.',country_url)
        if len(facts)<10: fact('hemisphere',f'{name} lies in the {"Northern" if float(r[4])>=0 else "Southern"} Hemisphere.')
        facts=facts[:10]
        if len(facts)!=10: raise ValueError(f'{gid} has only {len(facts)} sourced facts')
        result.append({'id':'geonames:'+gid,'geonamesId':int(gid),'name':name,'nameAscii':r[2],'aliases':r[3].split(',') if r[3] else [],'countryCode':r[8],'country':c[4],'regionCode':r[10],'region':region,'kind':'district' if gid in district_links else 'city','parentId':'geonames:'+district_links[gid] if gid in district_links else None,'lat':float(r[4]),'lng':float(r[5]),'population':int(r[14]) or None,'populationYear':None,'timezone':r[17],'sourceFeatureCode':r[7],'sourceUrl':source,'sourceModified':r[18],'selection':selections[gid],'facts':facts,'mapStatus':'not-prepared','boundaryStatus':'source-available' if gid in BOROUGHS else 'needs-source','factsStatus':'geographic-baseline; editorial-enrichment-pending'})
    result.sort(key=lambda p:(p['selection']['priority'],p['countryCode'],p['regionCode'],p['selection']['rank'] or 0,p['id']))
    shards=[]
    for cc in ['US']+[r[0] for r in top]:
        places=[p for p in result if p['countryCode']==cc]
        shards.append({'countryCode':cc,'places':len(places),**immutable(dest,cc,{'schemaVersion':1,'places':places})})
    source_records=[]
    for filename in ['cities500.zip','countryInfo.txt','admin1CodesASCII.txt','hierarchy.zip','readme.txt','nyc-boroughs.geojson']:
        p=src/filename
        source_records.append({'file':filename,'sha256':sha(p.read_bytes()),'bytes':p.stat().st_size,'url':('https://data.cityofnewyork.us/resource/gthc-hcne.geojson' if filename.startswith('nyc-') else 'https://download.geonames.org/export/dump/'+filename)})
    summary={'schemaVersion':1,'snapshotDate':'2026-11-02','status':'inventory-built; no new maps approved','selection':{'usStates':50,'perState':50,'priorityPerState':2,'internationalCountries':50,'perCountry':200,'ranking':'GeoNames recorded population descending; ties by stable GeoNames ID; no synchronized population year; populated places, not legally incorporated cities','districts':'explicit GeoNames hierarchy links plus NYC DCP borough parentage; no distance-based guesses'},'counts':{'places':len(result),'cities':sum(p['kind']=='city' for p in result),'districts':len(district_links),'priorityCities':sum(p['selection']['priority']==1 for p in result),'facts':len(result)*10,'mapPackagesReady':0},'countryRanking':[{'code':r[0],'name':r[4],'sourcePopulation':int(r[7])} for r in top],'shortfalls':deficits,'sources':source_records,'attribution':'GeoNames — CC BY 4.0. NYC DCP borough boundary source retained separately. OSM geometry requires its own ODbL attribution.','shards':shards}
    manifest=immutable(dest,'inventory',summary)
    (out/'inventory-pointer.json').write_text(json.dumps(manifest,indent=2)+'\n')
    db=sqlite3.connect(out/'catalog.sqlite'); db.execute('PRAGMA foreign_keys=ON')
    db.executescript('CREATE TABLE IF NOT EXISTS places(id TEXT PRIMARY KEY,parent_id TEXT REFERENCES places(id) DEFERRABLE INITIALLY DEFERRED,country_code TEXT NOT NULL,region_code TEXT,kind TEXT NOT NULL,population INTEGER,priority INTEGER NOT NULL,record_json TEXT NOT NULL); CREATE INDEX IF NOT EXISTS places_scope ON places(country_code,region_code,population DESC); CREATE INDEX IF NOT EXISTS places_parent ON places(parent_id); CREATE TABLE IF NOT EXISTS facts(place_id TEXT REFERENCES places(id), ordinal INTEGER,text TEXT NOT NULL,source_url TEXT NOT NULL,PRIMARY KEY(place_id,ordinal));')
    with db:
        db.execute('DELETE FROM facts');db.execute('DELETE FROM places')
        db.executemany('INSERT INTO places VALUES(?,?,?,?,?,?,?,?)',[(p['id'],p['parentId'],p['countryCode'],p['regionCode'],p['kind'],p['population'],p['selection']['priority'],encoded(p).decode()) for p in result])
        db.executemany('INSERT INTO facts VALUES(?,?,?,?)',[(p['id'],i,f['text'],f['sourceUrl']) for p in result for i,f in enumerate(p['facts'],1)])
    assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'; assert not db.execute('PRAGMA foreign_key_check').fetchall();db.close()
    (out/'summary.json').write_text(json.dumps({**summary,'shards':len(shards),'manifest':manifest},indent=2)+'\n')
    print(json.dumps({'counts':summary['counts'],'shortfalls':deficits,'manifest':manifest},indent=2))
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--sources',type=Path,default=ROOT/'output/city-catalog-20261102/sources');ap.add_argument('--dest',type=Path,default=ROOT/'data/city-catalog');ap.add_argument('--output',type=Path,default=ROOT/'output/city-catalog-20261102');a=ap.parse_args();build(a.sources,a.dest,a.output)
