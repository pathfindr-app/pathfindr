"""Build stable atlas references from reviewed Maui OSM places and parks."""
import json,unicodedata
from pathlib import Path
root=Path(__file__).resolve().parents[1];src=root/'output/print-studio/hawaii-source'
p=root/'prints/data/maui.json';maui=json.loads(p.read_text());items=[]
names=['Haʻikū','Hāliʻimaile','Hāmākuapoko','Honokōhau','Honokōwai','Kahakuloa','Keʻanae','Kēōkea','Kīpahulu','Launiupoko','Mākena','Nāpili','Olowalu','Pukalani','Waikapū','ʻUlupalakua','Waiheʻe','Wailua','Huelo']
for name in names:
 label=next(l for l in maui['labels'] if l['name']==name)
 items.append({'name':name,'placeName':name,'pos':label['pos'],'kind':'community'})
raw={e['id']:e for f in ['maui-index-source.json','maui-index-extra.json','maui-kipahulu.json'] for e in json.loads((src/f).read_text())['elements']}
for ident,name,kind in [(232208128,'Waiʻānapanapa State Park','state park'),(333931213,'ʻĪao Valley State Monument','state monument'),(341322348,'Mākena State Park','state park'),(796670862,'Halekiʻi-Pihana Heiau State Monument','state monument'),(1002697151,'Polipoli Spring State Recreation Area','state recreation area'),(303421043,'Māʻalaea Harbor','harbor'),(241071269,'Haleakalā NP · Summit visitor center','national park visitor center'),(44996420,'Haleakalā NP · Kīpahulu visitor center','national park visitor center')]:
 e=raw[ident];c=e.get('center',e)
 item={'name':name,'pos':[c['lon'],c['lat']],'kind':kind,'source':f"https://www.openstreetmap.org/{e['type']}/{ident}"}
 if ident==303421043:item['placeName']='Māʻalaea'
 items.append(item)
def sortkey(i):return ''.join(c for c in unicodedata.normalize('NFD',i['name']) if not unicodedata.combining(c) and c!='ʻ').lower()
items.sort(key=sortkey)
for i,item in enumerate(items):item['code']=f'A{i+1:02}'
(root/'prints/data/maui-gazetteer.json').write_text(json.dumps(items,ensure_ascii=False,indent=2)+'\n')
maui['gazetteer']=items;p.write_text(json.dumps(maui,ensure_ascii=False,separators=(',',':'),allow_nan=False))
print(f'{len(items)} indexed places')
