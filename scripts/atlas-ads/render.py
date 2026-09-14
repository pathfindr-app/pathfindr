"""Reproducible Blender product photography for the Personal Atlas.
Run with Blender --background --python scripts/atlas-ads/render.py -- --mode preview
"""
import bpy, math, os, sys, argparse
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'output/personal-atlas-ads'
parser = argparse.ArgumentParser()
parser.add_argument('--mode', choices=['preview','stills','animation'], default='preview')
parser.add_argument('--start', type=int, default=1)
parser.add_argument('--end', type=int, default=288)
parser.add_argument('--step', type=int, default=4, help='Source frame spacing; final export interpolates each shot separately.')
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=48
scene.cycles.use_denoising=True
try:
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='METAL'; prefs.get_devices()
    for device in prefs.devices: device.use=device.type=='METAL'
    scene.cycles.device='GPU'
except Exception: pass
scene.render.resolution_x=1080; scene.render.resolution_y=1920
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.fps=24
scene.world.color=(0.18,0.18,0.18)
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=-1.85

def material(name,color,roughness=.8):
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    p=mat.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=roughness
    return mat

surface=material('Warm ivory studio surface',(0.62,.59,.53))
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.0005))
bpy.context.object.name='Seamless warm studio';bpy.context.object.data.materials.append(surface)

# A single unframed sheet preserving the artwork's 4:5 aspect ratio.
# Actual paper stock and finish must be compared with a supplier sample before publication.
paper=material('Actual atlas artwork on matte paper',(1,1,1),.76)
n=paper.node_tree.nodes;l=paper.node_tree.links;p=n.get('Principled BSDF')
tex=n.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(OUT/'atlas-artwork.png'))
tex.interpolation='Linear';l.new(tex.outputs['Color'],p.inputs['Base Color'])
noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=1700
noise.inputs['Detail'].default_value=2
bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.12
bump.inputs['Distance'].default_value=.000025
l.new(noise.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs['Normal'],p.inputs['Normal'])
edge=material('Matte paper edge',(.82,.76,.65),.9)
# Grid gives the paper an almost imperceptible natural lift at the upper right corner.
verts=[];faces=[];nx=60;ny=75;w=.24;h=.30
for j in range(ny+1):
    for i in range(nx+1):
        u=i/nx;v=j/ny
        z=.00035+.0018*(u**8)*(v**7)+.00025*math.sin(u*math.pi)*math.sin(v*math.pi)
        verts.append(((u-.5)*w,(v-.5)*h,z))
for j in range(ny):
    for i in range(nx):
        a=j*(nx+1)+i;faces.append((a,a+1,a+nx+2,a+nx+1))
mesh=bpy.data.meshes.new('Sheet mesh');mesh.from_pydata(verts,[],faces);mesh.update()
obj=bpy.data.objects.new('Personal Atlas — Maui — unframed sheet',mesh);scene.collection.objects.link(obj)
obj.data.materials.append(paper);obj.data.materials.append(edge)
uv=mesh.uv_layers.new(name='Print artwork')
for poly in mesh.polygons:
    poly.use_smooth=True
    for idx in poly.loop_indices:
        vi=mesh.loops[idx].vertex_index;uv.data[idx].uv=(vi%(nx+1)/nx,vi//(nx+1)/ny)
solid=obj.modifiers.new('Paper thickness','SOLIDIFY');solid.thickness=.0003;solid.offset=-1;solid.material_offset=1

def area(name,loc,power,size,color,target=(0,0,0),size_y=None):
    data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='RECTANGLE';data.size=size;data.size_y=size_y or size
    data.color=color;ob=bpy.data.objects.new(name,data);scene.collection.objects.link(ob);ob.location=loc
    ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
area('Large window key',(-.32,.12,.48),18,.38,(1,.91,.79),size_y=.6)
area('Soft neutral fill',(.3,-.1,.35),5,.45,(.85,.92,1))
area('Paper edge light',(.15,.35,.24),5,.24,(1,.94,.85))

data=bpy.data.cameras.new('Product camera');cam=bpy.data.objects.new('Product camera',data);scene.collection.objects.link(cam);scene.camera=cam
data.lens=60;data.sensor_width=36;data.clip_start=.005
data.dof.use_dof=True;data.dof.aperture_blades=9
focus=bpy.data.objects.new('Focus on printed detail',None);scene.collection.objects.link(focus);data.dof.focus_object=focus

# All coordinates in meters. Each shot has a genuine camera move and focus tracking.
shots=[
 ('01-lettering',(0,.055,.145),(0,.113,.0006),(.012,.06,.153),(.012,.115,.0006),8.0),
 ('02-recollections',(-.066,-.154,.125),(-.060,-.097,.0006),(-.048,-.144,.133),(-.043,-.093,.0006),11.0),
 ('03-cartography',(.012,-.018,.160),(.021,.025,.0006),(.025,-.009,.172),(.032,.031,.0006),8.0),
 ('04-full-atlas',(.016,-.175,.87),(0,.008,0),(.006,-.145,.92),(0,.008,0),32.0),
]
def set_camera(shot,t):
    name,a,b,c,d,f=shot
    cam.location=Vector(a).lerp(Vector(c),t)
    target=Vector(b).lerp(Vector(d),t);focus.location=target
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    data.dof.aperture_fstop=f

scene.frame_start=1;scene.frame_end=288
for k,shot in enumerate(shots):
    for fr,t in [(k*72+1,0),(k*72+72,1)]:
        set_camera(shot,t)
        for ob in (cam,focus):
            ob.keyframe_insert(data_path='location',frame=fr)
        cam.keyframe_insert(data_path='rotation_euler',frame=fr)
        data.dof.keyframe_insert(data_path='aperture_fstop',frame=fr)
for block in (cam,focus,data):
    if block.animation_data and block.animation_data.action:
        for fc in block.animation_data.action.fcurves:
            for kp in fc.keyframe_points:kp.interpolation='LINEAR'
scene.frame_set(253)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'personal-atlas-studio.blend'))
# Embed the exact print texture so the scene can move to another machine.
bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'personal-atlas-studio.blend'))
if args.mode=='preview':
    scene.cycles.samples=24;scene.render.resolution_percentage=50
    for k,shot in enumerate(shots):
        scene.frame_set(k*72+36)
        scene.render.filepath=str(OUT/f'preview-{k+1}.png');bpy.ops.render.render(write_still=True)
elif args.mode=='stills':
    scene.cycles.samples=96
    scene.render.resolution_x=1600;scene.render.resolution_y=2000
    for k,shot in enumerate(shots):
        scene.frame_set(k*72+36)
        scene.render.filepath=str(OUT/'stills'/f'{shot[0]}.png');bpy.ops.render.render(write_still=True)
else:
    scene.render.engine='BLENDER_EEVEE_NEXT'
    scene.eevee.taa_render_samples=16
    scene.cycles.samples=24
    scene.render.resolution_x=1080;scene.render.resolution_y=1920
    frames=sorted(set(range(1,289,args.step))|{72,144,216,288})
    for frame in frames:
        if frame < args.start or frame > args.end:continue
        scene.frame_set(frame);scene.render.filepath=str(OUT/'frames'/f'{frame:04d}.png')
        if not Path(scene.render.filepath).exists():bpy.ops.render.render(write_still=True)
