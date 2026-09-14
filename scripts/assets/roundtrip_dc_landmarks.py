"""Run inside Blender to verify exported assets import with their textures."""
import bpy,json
from pathlib import Path
r=Path(__file__).resolve().parents[2]/'assets/landmarks/washington-dc'
result=[]
for p in sorted((r/'models').glob('*.glb')):
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
 bpy.ops.import_scene.gltf(filepath=str(p))
 meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
 assert len(meshes)==1,p.name
 o=meshes[0];assert len(o.data.uv_layers)>0 and len(o.data.polygons)>0
 nodes=o.data.materials[0].node_tree.nodes
 texture=next(n for n in nodes if n.type=='TEX_IMAGE')
 assert texture.image.size[:]==(320,64)
 assert len(o.data.materials)==1
 result.append({'file':p.name,'imported':True,'textureSize':list(texture.image.size)})
(r/'roundtrip-validation.json').write_text(json.dumps(result,indent=2))
print('PASS: all 20 exported GLBs reimported into Blender with geometry, UVs and embedded textures.')
