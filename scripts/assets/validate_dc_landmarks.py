"""Validate the delivered GLB containers, geometry bounds, UVs and embedded textures."""
import json, struct, math
from pathlib import Path
r=Path(__file__).resolve().parents[2]/'assets/landmarks/washington-dc'
report=[]
for p in sorted((r/'models').glob('*.glb')):
 b=p.read_bytes();magic,version,size=struct.unpack_from('<4sII',b)
 assert (magic,version,size)==(b'glTF',2,len(b)),p
 length,kind=struct.unpack_from('<II',b,12);assert kind==0x4e4f534a
 g=json.loads(b[20:20+length]);assert g['asset']['version']=='2.0'
 binary_start=20+length+8
 assert len(g['meshes'])==1 and len(g['meshes'][0]['primitives'])==1
 assert len(g['materials'])==1
 assert len(g['images'])==1 and 'bufferView' in g['images'][0]
 img=g['bufferViews'][g['images'][0]['bufferView']];start=binary_start+img.get('byteOffset',0)
 assert b[start:start+8]==b'\x89PNG\r\n\x1a\n'
 primitive=g['meshes'][0]['primitives'][0];attrs=primitive['attributes']
 assert all(k in attrs for k in ['POSITION','NORMAL','TEXCOORD_0'])
 pos=g['accessors'][attrs['POSITION']]
 assert all(math.isfinite(v) for v in pos['min']+pos['max'])
 assert all(a<z for a,z in zip(pos['min'],pos['max']))
 triangles=g['accessors'][primitive['indices']]['count']//3
 report.append({'file':p.name,'triangles':triangles,'bytes':len(b),'meshCount':1,'materialCount':1,'embeddedTexture':True})
assert len(report)==20
(r/'validation.json').write_text(json.dumps({'passed':True,'files':report},indent=2))
print('PASS: 20 GLBs; valid containers, nonzero geometry, UVs, normals, single primitive/material and embedded PNG.')
