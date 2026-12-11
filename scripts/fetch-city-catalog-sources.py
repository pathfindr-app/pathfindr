#!/usr/bin/env python3
"""Download public preparation sources. No credentials or remote writes."""
import argparse,subprocess
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--output',type=Path,default=Path('output/city-catalog-20261102/sources'));a=p.parse_args();a.output.mkdir(parents=True,exist_ok=True)
urls={name:'https://download.geonames.org/export/dump/'+name for name in ['cities500.zip','countryInfo.txt','admin1CodesASCII.txt','hierarchy.zip','readme.txt']}
urls['nyc-boroughs.geojson']='https://data.cityofnewyork.us/resource/gthc-hcne.geojson'
for name,url in urls.items():
 dest=a.output/name
 if dest.exists(): print('Retained existing source:',name);continue
 temp=dest.with_suffix(dest.suffix+'.partial')
 subprocess.run(['curl','--fail','--location','--silent','--show-error','--retry','2','--max-time','120',url,'--output',str(temp)],check=True)
 temp.replace(dest);print('Downloaded:',name)
