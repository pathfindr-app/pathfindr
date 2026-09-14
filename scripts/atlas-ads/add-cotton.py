"""Add editable photographic cotton grain to a separate copy of the atlas scene."""
import bpy,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'output/personal-atlas-ads'
ASSETS=OUT/'cotton-material'
bpy.ops.wm.open_mainfile(filepath=str(OUT/'personal-atlas-studio.blend'))
scene=bpy.context.scene
mat=bpy.data.materials.get('Actual atlas artwork on matte paper')
mat.name='Personal Atlas · photographic cotton paper'
n=mat.node_tree.nodes;l=mat.node_tree.links;n.clear()
out=n.new('ShaderNodeOutputMaterial');out.location=(750,150)
art=n.new('ShaderNodeTexImage');art.label='ACTUAL ATLAS · original lettering, no simulated paper grain';art.location=(-600,350)
art.image=bpy.data.images.load(str(ASSETS/'atlas-artwork-clean.png'));art.interpolation='Linear'
uv=n.new('ShaderNodeTexCoord');uv.location=(-850,0)
group=bpy.data.node_groups.new('Cotton paper + printed atlas · editable controls','ShaderNodeTree')
def socket(name,typ,default=None,lo=None,hi=None):
    s=group.interface.new_socket(name=name,in_out='INPUT',socket_type=typ)
    if default is not None:s.default_value=default
    if lo is not None:s.min_value=lo
    if hi is not None:s.max_value=hi
    return s
socket('Artwork','NodeSocketColor',(1,1,1,1))
socket('UV','NodeSocketVector')
socket('Grain repeats','NodeSocketFloat',3.0,.5,12)
socket('Photo / artwork mix','NodeSocketFloat',.32,0,1)
socket('Relief strength','NodeSocketFloat',.45,0,1)
socket('Relief depth (m)','NodeSocketFloat',.00018,0,.001)
socket('Matte roughness','NodeSocketFloat',.82,.3,1)
group.interface.new_socket(name='Surface',in_out='OUTPUT',socket_type='NodeSocketShader')
gn=group.nodes;gl=group.links
inp=gn.new('NodeGroupInput');inp.location=(-900,250)
gout=gn.new('NodeGroupOutput');gout.location=(800,250)
aspect=gn.new('ShaderNodeMath');aspect.operation='MULTIPLY';aspect.inputs[1].default_value=1.25/(1433/1359);aspect.location=(-700,-120)
gl.new(inp.outputs['Grain repeats'],aspect.inputs[0])
xyz=gn.new('ShaderNodeCombineXYZ');xyz.location=(-500,-80);xyz.inputs['Z'].default_value=1
gl.new(inp.outputs['Grain repeats'],xyz.inputs['X']);gl.new(aspect.outputs[0],xyz.inputs['Y'])
scale=gn.new('ShaderNodeVectorMath');scale.operation='MULTIPLY';scale.location=(-300,-80)
gl.new(inp.outputs['UV'],scale.inputs[0]);gl.new(xyz.outputs[0],scale.inputs[1])
photo=gn.new('ShaderNodeTexImage');photo.label='REAL COTTON PHOTO · flattened illumination, mirrored edges';photo.location=(-60,-180)
photo.image=bpy.data.images.load(str(ASSETS/'cotton-grain-seamless.png'));photo.image.colorspace_settings.name='Non-Color';photo.extension='REPEAT'
gl.new(scale.outputs[0],photo.inputs['Vector'])
remap=gn.new('ShaderNodeMapRange');remap.label='Subtle paper luminance variation';remap.location=(170,-100)
remap.inputs['To Min'].default_value=.80;remap.inputs['To Max'].default_value=1.08
gl.new(photo.outputs['Color'],remap.inputs['Value'])
mix=gn.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.label='Mix photographic paper with printed artwork';mix.location=(360,350)
gl.new(inp.outputs['Photo / artwork mix'],mix.inputs[0]);gl.new(inp.outputs['Artwork'],mix.inputs[1]);gl.new(remap.outputs['Result'],mix.inputs[2])
bump=gn.new('ShaderNodeBump');bump.label='Photographic relief estimate · not a measured height scan';bump.location=(380,-50)
gl.new(photo.outputs['Color'],bump.inputs['Height']);gl.new(inp.outputs['Relief strength'],bump.inputs['Strength']);gl.new(inp.outputs['Relief depth (m)'],bump.inputs['Distance'])
rough=gn.new('ShaderNodeMapRange');rough.location=(180,-400);rough.inputs['To Min'].default_value=-.07;rough.inputs['To Max'].default_value=.07
gl.new(photo.outputs['Color'],rough.inputs['Value'])
add=gn.new('ShaderNodeMath');add.operation='ADD';add.use_clamp=True;add.location=(400,-330)
gl.new(rough.outputs['Result'],add.inputs[0]);gl.new(inp.outputs['Matte roughness'],add.inputs[1])
p=gn.new('ShaderNodeBsdfPrincipled');p.location=(590,250);p.inputs['Specular IOR Level'].default_value=.25
gl.new(mix.outputs[0],p.inputs['Base Color']);gl.new(bump.outputs[0],p.inputs['Normal']);gl.new(add.outputs[0],p.inputs['Roughness']);gl.new(p.outputs[0],gout.inputs['Surface'])
node=n.new('ShaderNodeGroup');node.node_tree=group;node.location=(100,150);node.width=330;node.label='EDIT THESE CONTROLS'
l.new(art.outputs['Color'],node.inputs['Artwork']);l.new(uv.outputs['UV'],node.inputs['UV']);l.new(node.outputs['Surface'],out.inputs['Surface'])
sheet=next(o for o in scene.objects if o.name.startswith('Personal Atlas'))
bpy.ops.object.select_all(action='DESELECT');sheet.select_set(True);bpy.context.view_layer.objects.active=sheet
scene.frame_set(36)
scene.render.engine='CYCLES';scene.cycles.samples=64
scene.render.resolution_x=1080;scene.render.resolution_y=1920
for img in list(bpy.data.images):
    if img.users==0 and img.type=='IMAGE':bpy.data.images.remove(img)
notes=bpy.data.texts.new('READ ME · Cotton material and source')
notes.write((ASSETS/'README.md').read_text())
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':area.spaces.active.region_3d.view_perspective='CAMERA'
bpy.ops.file.pack_all()
target=OUT/'personal-atlas-cotton-paper.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(target),compress=True)
print(json.dumps({'saved':str(target),'packed_images':[{'name':i.name,'size':list(i.size),'packed':bool(i.packed_file)} for i in bpy.data.images if i.type=='IMAGE']}))
scene.render.engine='BLENDER_EEVEE_NEXT';scene.eevee.taa_render_samples=64
scene.render.resolution_x=1200;scene.render.resolution_y=1500
scene.render.filepath=str(ASSETS/'cotton-material-preview.png');bpy.ops.render.render(write_still=True)
