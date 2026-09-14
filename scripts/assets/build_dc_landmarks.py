"""Rebuild Pathfindr's photo-referenced DC miniature pack with Blender 5.2.
Run: blender --background --python scripts/assets/build_dc_landmarks.py
"""
import bpy, math, random, json
from pathlib import Path
from mathutils import Vector
R = Path(__file__).resolve().parents[2] / 'assets/landmarks/washington-dc'
random.seed(92)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
for c in list(bpy.data.collections):
 if c.name != 'Collection': bpy.data.collections.remove(c)
# One UV atlas with ten subtly mottled paint swatches. Original texture, no photo pixels.
colors=['e8dcca','c4bcae','425268','81b5ac','d7b37b','c87e70','e7b4cb','294338','29323f','f5deb0']
N=320; tile=32
im=bpy.data.images.new('Pathfindr_DC_PaintedPalette',width=N,height=64,alpha=True)
pixels=[]
for y in range(64):
 for x in range(N):
  c=colors[x//tile]; rgb=[int(c[i:i+2],16)/255 for i in (0,2,4)]
  grain=random.uniform(-.018,.018)+.012*math.sin(x*.7+y*.34)+.012*math.sin(y*.15)
  pixels.extend([max(0,min(1,v+grain)) for v in rgb]+[1])
im.pixels=pixels; im.filepath_raw=str(R/'textures/painted-palette.png'); im.file_format='PNG'; im.save(); im.pack()
mat=bpy.data.materials.new('DC | matte painted ceramic'); mat.use_nodes=True
bs=mat.node_tree.nodes.get('Principled BSDF'); bs.inputs['Roughness'].default_value=.83
tex=mat.node_tree.nodes.new('ShaderNodeTexImage'); tex.image=im; tex.interpolation='Linear'; mat.node_tree.links.new(tex.outputs['Color'],bs.inputs['Base Color'])
cur=None
category="architecture"

def finish(o,n,sw=0):
 o.name=n
 o['asset_part']=category
 for c in list(o.users_collection): c.objects.unlink(o)
 cur.objects.link(o)
 if o.type=='MESH':
  o.data.materials.clear(); o.data.materials.append(mat)
  uv=o.data.uv_layers.active or o.data.uv_layers.new(name='PaintUV')
  for p in o.data.polygons:
   # Project each face onto its two dominant axes, staying inside its palette cell.
   axes=sorted(range(3),key=lambda i:abs(p.normal[i]))[:2]
   for li in p.loop_indices:
    co=o.data.vertices[o.data.loops[li].vertex_index].co
    uv.data[li].uv=((sw+ .12+.76*(co[axes[0]]*.19%1))/10,.12+.76*(co[axes[1]]*.19%1))
 return o

def box(n,loc,dim,sw=0,bevel=.035):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object; o.dimensions=dim
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if bevel:
  m=o.modifiers.new('Soft chipped edges','BEVEL'); m.width=bevel; m.segments=1
  bpy.ops.object.modifier_apply(modifier=m.name)
 return finish(o,n,sw)
def cyl(n,loc,r,h,sw=0,verts=12,r2=None):
 bpy.ops.mesh.primitive_cone_add(vertices=verts,radius1=r,radius2=r if r2 is None else r2,depth=h,location=loc)
 return finish(bpy.context.object,n,sw)
def ico(n,loc,scale,sw=0):
 bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1,location=loc); o=bpy.context.object; o.scale=scale
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); return finish(o,n,sw)
def mesh(n,v,f,sw=0):
 me=bpy.data.meshes.new(n); me.from_pydata(v,[],f); me.update(); o=bpy.data.objects.new(n,me); cur.objects.link(o); return finish(o,n,sw)
def roof(n,x,y,z,w,d,h,sw=2):
 return mesh(n,[(x-w/2,y-d/2,z),(x+w/2,y-d/2,z),(x+w/2,y+d/2,z),(x-w/2,y+d/2,z),(x,y-d/2,z+h),(x,y+d/2,z+h)],[(0,1,4),(3,5,2),(0,4,5,3),(1,2,5,4),(0,3,2,1)],sw)
def dome(n,z,r,h,sw=0,xy=(0,0)):
 seg=20; rings=7; vs=[]
 for j in range(rings+1):
  t=(math.pi/2)*j/rings
  for i in range(seg):
   a=i*math.tau/seg; vs.append((xy[0]+r*math.cos(t)*math.cos(a),xy[1]+r*math.cos(t)*math.sin(a),z+h*math.sin(t)))
 fs=[]
 for j in range(rings):
  for i in range(seg):
   a=j*seg+i;b=j*seg+(i+1)%seg;fs.append((a,b,b+seg,a+seg))
 fs.append(tuple(reversed(range(seg))));return mesh(n,vs,fs,sw)
def col(x,y,z,h,r=.18):
 cyl('Column shaft',(x,y,z+h/2),r,h,0,8,r*.85)
 box('Column capital',(x,y,z+h),(.50,.50,.14),0,.01)
 box('Column foot',(x,y,z),(.48,.48,.15),1,.01)
def steps(w,d=3,y=-4,n=6,z=.35):
 for i in range(n):box('Broad stone steps',(0,y+i*.20,z+i*.11),(w-i*.13,d-i*.35,.18),1,.025)
def windows(w,y,z,rows=2,n=9):
 for j in range(rows):
  for i in range(n):
   x=-w/2+(i+.5)*w/n
   box('Window ivory surround',(x,y,z+j*.95),(.43,.09,.68),0,.01)
   box('Recessed warm window',(x,y-.055,z+j*.95),(.31,.035,.53),2 if i%3 else 9,.006)
   box('Window mullion',(x,y-.079,z+j*.95),(.035,.025,.53),1,0)
def tree(x,y,s=1,pink=True):
 cyl('Cherry trunk',(x,y,.55*s),.09*s,1.1*s,5,6)
 for dx,dy,dz,r in [(-.27,0,1.3,.55),(.27,.07,1.48,.63),(0,-.25,1.75,.58)]:
  ico('Cherry blossom' if pink else 'Faceted foliage',(x+dx*s,y+dy*s,dz*s),(r*s,r*s,r*s),6 if pink else 3)
def base(w=14,d=11):
 global category
 category="environment"
 box('Removable display plinth',(0,0,-.32),(w,d,.6),2,.2)
 box('Garden ground',(0,0,.025),(w-.25,d-.25,.12),7,.12)
 box('Entry path',(0,-d*.30,.10),(2.5,d*.38,.08),1,.04)
 for x,y in [(-w*.4,-d*.30),(w*.4,-d*.30),(-w*.4,d*.32),(w*.4,d*.32)]:tree(x,y,.8)
 category="architecture"
def flag(x,y,z):
 cyl('Flag pole',(x,y,z+.75),.027,1.5,4,6)
 box('Flag',(x+.29,y,z+1.23),(.58,.025,.34),0,0)
 for j in range(3):box('Flag stripe',(x+.29,y-.016,z+1.1+j*.11),(.58,.012,.045),5,0)
 box('Flag canton',(x+.12,y-.027,z+1.30),(.24,.012,.18),2,0)
def figure(x,y,z,s=1,seated=False):
 box('Sculpted torso',(x,y,z+1.0*s),(.65*s,.40*s,.85*s),0,.12*s)
 ico('Sculpted head',(x,y-.02*s,z+1.65*s),(.24*s,.23*s,.3*s),0)
 if seated:
  box('Chair',(x,y+.15*s,z+.7*s),(1*s,.6*s,1.2*s),1,.04)
  for dx in [-.24,.24]:box('Seated legs',(x+dx*s,y-.28*s,z+.36*s),(.25*s,.6*s,.65*s),0,.04)
 else:box('Sculpted lower body',(x,y,z+.37*s),(.55*s,.4*s,.7*s),0,.04)
 for dx,rot in [(-.21,-.25),(.21,.25)]:
  o=box('Folded arm',(x+dx*s,y-.27*s,z+1.04*s),(.48*s,.18*s,.20*s),0,.035);o.rotation_euler.y=rot

def capitol():
 base(20,12);steps(7,y=-3.5)
 box('Central rotunda block',(0,0,2.1),(5,5,3.7))
 for x in [-6.1,6.1]:
  box('Congress wing',(x,.3,1.9),(7.2,4.5,3.3));box('Wing cornice',(x,.3,3.63),(7.5,4.8,.26),1)
  box('Patinated wing roof',(x,.3,3.79),(6.9,4.15,.10),3)
  for k in range(8):col(x-2.8+k*.8,-2.25,1.55,1.88,.115)
  for j in range(2):
   for i in range(10):box('Wing windows',(x-3.15+i*.7,-1.98,1.2+j*1.15),(.32,.08,.65),2,.01)
 box('Center portico roof',(0,-2.95,3.8),(5.4,1.6,.28))
 for x in [-2,-1.2,-.4,.4,1.2,2]:col(x,-3.45,.8,2.8,.17)
 roof('Pediment',0,-3,3.93,5.5,1.6,.9,0)
 cyl('Dome drum',(0,0,4.9),1.9,1.8,2,20)
 for i in range(20):
  a=i*math.tau/20;col(1.88*math.cos(a),1.88*math.sin(a),4.25,1.24,.095)
 cyl('Dome cornice',(0,0,5.65),2.08,.22,1,20)
 dome('Ribbed Capitol dome',5.76,1.92,2.4)
 cyl('Lantern',(0,0,8.4),.37,.65,0,10);dome('Lantern cap',8.73,.43,.32)
 cyl('Freedom statue base',(0,0,9.13),.16,.28,4,8);ico('Freedom silhouette',(0,0,9.44),(.14,.13,.25),4)
 flag(-5,0,3.8);flag(5,0,3.8)
def white():
 base(15,10);box('Executive residence',(0,0,1.8),(9,4.3,3.2)); windows(8.7,-2.19,1,3,11)
 box('Roof cornice',(0,0,3.48),(9.4,4.6,.23));box('Slate roof',(0,0,3.63),(8.9,4.1,.18),2)
 for x in [-4.35,4.35]:box('Roof balustrade',(x,0,3.9),(.13,4.4,.5))
 for y in [-2.1,2.1]:
  box('Roof rail',(0,y,4.05),(8.8,.12,.13))
  for x in range(-4,5):box('Baluster',(x,y,3.85),(.1,.1,.35),0,.01)
 for x in [-1.7,-1,-.34,.34,1,1.7]:col(x,-3.1,.55,2.8,.14)
 box('Portico cornice',(0,-2.8,3.45),(4.1,1.7,.22));roof('North portico pediment',0,-2.8,3.56,4.2,1.8,.8,0)
 steps(4,y=-3.35,n=4);flag(0,0,3.9)
 for x in [-3.4,3.4]:cyl('Chimney',(x,.5,4),.18,.7,0,4)
 cyl('Fountain rim',(0,-4,.22),.75,.22,1,16);cyl('Fountain water',(0,-4,.35),.63,.06,3,16)
def washington():
 base(10,10)
 for i in range(3):box('Obelisk pedestal',(0,0,.2+i*.14),(3-i*.3,3-i*.3,.25),1)
 # Square shaft with reference's visible lower stone color break.
 for z,h,r,r2,sw in [(2.15,3.5,1.03,.92,1),(7.4,7,.92,.65,0)]:
  o=cyl('Tapered square shaft',(0,0,z),r,h,sw,4,r2);o.rotation_euler.z=math.pi/4
 o=cyl('Pyramidion',(0,0,11.65),.65,1.5,0,4,0);o.rotation_euler.z=math.pi/4
 for i in range(16):
  a=i*math.tau/16;flag(3.1*math.cos(a),3.1*math.sin(a),.2)
def lincoln():
 base(15,13);steps(9,4,-4,8)
 box('Temple platform',(0,0,.9),(9.6,7.2,.5),1)
 box('Interior cella',(0,.5,2.45),(6,4.4,2.6),1)
 box('Open entrance shadow',(0,-1.73,2.2),(2.3,.06,2.5),8)
 # 36 perimeter columns: twelve on each long side, eight on ends including corners.
 for x in [-4.1,4.1]:
  for i in range(12):col(x,-2.9+i*5.8/11,1.2,3.2,.22)
 for y in [-2.9,2.9]:
  for i in range(1,7):col(-4.1+i*8.2/7,y,1.2,3.2,.22)
 box('Entablature',(0,0,4.53),(9.4,6.8,.48));box('Attic',(0,0,4.96),(8.6,6.1,.45),1);box('Flat temple roof',(0,0,5.25),(8.9,6.4,.18))
 box('Recessed slate roof',(0,0,5.37),(7.6,5.1,.08),2)
 figure(0,-2,1.3,.83,True)
 # Small reflecting pool extension.
 box('Reflecting pool lip',(0,-5.15,.15),(5.6,1.4,.18),1);box('Reflecting pool',(0,-5.15,.26),(5.3,1.12,.06),3)
def jefferson():
 base(13,12)
 for i in range(4):cyl('Circular stylobate',(0,0,.2+i*.16),4.4-i*.18,.22,1,24)
 for i in range(26):
  a=i*math.tau/26;col(3.28*math.cos(a),3.28*math.sin(a),.82,2.8,.16)
 cyl('Rotunda entablature',(0,0,3.75),3.67,.36,0,26);cyl('Dome drum',(0,0,4.03),3.23,.26,1,26);dome('Shallow Jefferson dome',4.16,3.27,1.65)
 for x in [-2,-1.2,-.4,.4,1.2,2]:col(x,-3.75,.84,2.8,.16)
 box('Portico entablature',(0,-3.5,3.76),(4.9,1.6,.3));roof('Classical pediment',0,-3.5,3.91,5,1.65,.72,0)
 steps(5,2.2,-4.45,5);figure(0,0,.9,1.22)
def castle():
 base(18,11);box('Red sandstone hall',(0,0,1.7),(12,3.1,3.1),5);roof('Great hall roof',0,0,3.25,12,3.4,1.3)
 for x in [-5.1,4.9]:
  box('Castle wing',(x,-.2,2),(2.1,4.4,3.7),5);roof('Wing steep roof',x,-.2,3.9,2.4,4.7,1.2)
 for x,y,w,h in [(-2,-.8,1.6,7),(1.1,-1.2,1.3,5.9),(5.4,.7,1.2,5.1),(-5.2,.8,1.05,5.5)]:
  box('Asymmetric castle tower',(x,y,h/2),(w,w,h),5)
  box('Tower cornice',(x,y,h-.12),(w+.2,w+.2,.25),5)
  
  if x in [-2,1.1]:
   for dx in [-w*.42,0,w*.42]:
    for dy in [-w*.42,w*.42]:box('Castle crenellation',(x+dx,y+dy,h+.16),(.22,.22,.35),5,.012)
  else:roof('Tower slate cap',x,y,h,w+.25,w+.25,.85)
  for j in range(3):box('Tower narrow window',(x,y-w/2-.03,h-1-j*.9),(.25,.06,.56),8,.01)
 for x in [-3.4,2.4]:
  cyl('Round turret',(x,-1.5,2.7),.52,5.1,5,10);cyl('Turret conical roof',(x,-1.5,5.8),.65,1.2,2,10,0)
 for x in [-4,-3,0,3,4]:
  box('Romanesque window',(x,-1.58,1.8),(.43,.06,.9),8,.02)
  o=cyl('Arched window head',(x,-1.6,2.25),.22,.05,8,12);o.rotation_euler.x=math.pi/2
 box('Entry arch shadow',(-2,-1.65,1.1),(.75,.08,1.5),8)
def cathedral():
 base(13,17);box('Long nave',(0,1,2.6),(3.5,10,4.8));roof('Nave pitched slate',0,1,5,3.8,10.3,1.7)
 box('Transept',(0,2,2.2),(8,2.5,4.1));roof('Transept roof',0,2,4.3,8.3,2.8,.8)
 for x,y,h in [(-2,-3.2,6.8),(2,-3.2,6.8),(0,2,8.3)]:
  box('Gothic square tower',(x,y,h/2),(1.65,1.9,h));box('Battlement cornice',(x,y,h),(1.95,2.15,.25),1)
  for dx in [-.73,.73]:
   for dy in [-.83,.83]:cyl('Gothic pinnacle',(x+dx,y+dy,h+.5),.16,1,0,6,0)
  for dx in [-.36,.36]:box('Belfry lancet',(x+dx,y-.97,h-1.1),(.22,.04,1.3),2,.01)
 box('West facade',(0,-4.1,2.8),(3.4,.5,5.2))
 o=cyl('Rose stone surround',(0,-4.43,3.6),.83,.12,1,16);o.rotation_euler.x=math.pi/2
 o=cyl('Rose glass',(0,-4.51,3.6),.66,.08,2,16);o.rotation_euler.x=math.pi/2
 for i in range(8):
  a=i*math.tau/8;o=box('Rose tracery',(math.sin(a)*.32,-4.57,3.6+math.cos(a)*.32),(.055,.035,.64),4,.0);o.rotation_euler.y=a
 for x in [-1,0,1]:
  box('West portal',(x,-4.46,1.1),(.7,.08,1.5),8);roof('Pointed portal',x,-4.47,1.85,.7,.08,.4,8)
 for x in [-2.1,2.1]:
  for y in [-1.5,0,1.5,3,4.5]:
   box('Buttress pier',(x,y,1.8),(.35,.4,3.3),1)
   box('Nave lancet',(x*.835,y,3.1),(.06,.52,1.7),2,.01)
 steps(5,2,-4.6,5)
def wwii():
 base(16,13)
 cyl('Oval plaza',(0,0,.15),5.5,.18,1,40).scale.y=.85
 cyl('Rainbow pool rim',(0,0,.31),3.45,.18,0,32).scale.y=.72
 cyl('Rainbow pool water',(0,0,.42),3.18,.08,3,32).scale.y=.72
 for i in range(56):
  a=.20+(i%28)*(math.pi-.40)/27+(math.pi if i>=28 else 0)
  x=5.25*math.cos(a);y=4.2*math.sin(a)
  o=box('Memorial pillar',(x,y,1.03),(.34,.40,1.75),0,.01);o.rotation_euler.z=a
  # Wreath as an eight-sided ring, facing inward.
  bpy.ops.mesh.primitive_torus_add(major_segments=8,minor_segments=3,location=(x*.965,y*.965,1.5),major_radius=.105,minor_radius=.035)
  o=bpy.context.object;o.rotation_euler=(math.pi/2,0,a+math.pi/2);finish(o,'Bronze wreath',4)
 for x in [-5.25,5.25]:
  for y in [-.67,.67]:box('Pavilion pier',(x,y,1.55),(.75,.42,2.9))
  box('Pavilion arch lintel',(x,0,3),(.95,1.8,.45));box('Pavilion crown',(x,0,3.38),(.72,1.4,.3),1)
 for x in [-1.7,1.7]:cyl('Fountain spray',(x,0,.72),.22,.55,3,8,.07)
def vietnam():
 base(15,10)
 # Two tapering wings meet at their tallest point; engraved strokes are abstract, never invented names.
 for sign in [-1,1]:
  for i in range(12):
   x=sign*(i+.5)*.48;y=(i+.5)*.20;h=2.05-i*.15
   o=box('Black granite wall panel',(x,y,h/2+.18),(.52,.24,h),8,.015);o.rotation_euler.z=sign*.395
   for j in range(max(1,int(h/.15)-1)):
    o=box('Abstract inscription line',(x,y-.14,.32+j*.15),(.36,.012,.013),1,0);o.rotation_euler.z=sign*.395
 box('Memorial path',(0,-.55,.13),(12,1.3,.1),1)
 for x in [-2,.4,2.7]:
  for d in [-.1,0,.1]:ico('Tribute blossom',(x+d,-.65,.25),(.08,.08,.07),6)
def mlk():
 base(12,10)
 for x in [-2.05,2.05]:
  ico('Mountain of Despair',(x,1.4,2.0),(1.45,1.35,2.4),1)
 box('Stone of Hope',(0,-.9,1.7),(2.25,1.35,3.3),0,.27)
 figure(0,-1.68,.45,1.72)
 for sign in [-1,1]:
  for i in range(5):
   a=(i*.14+.1);x=sign*(2.3+i*.6);y=.8+i*.2
   o=box('Curved quotation wall',(x,y,.75),(.66,.28,1.2),1);o.rotation_euler.z=sign*a

items=[('us-capitol','U.S. Capitol',capitol),('white-house','White House',white),('washington-monument','Washington Monument',washington),('lincoln-memorial','Lincoln Memorial',lincoln),('jefferson-memorial','Jefferson Memorial',jefferson),('smithsonian-castle','Smithsonian Castle',castle),('national-cathedral','National Cathedral',cathedral),('wwii-memorial','World War II Memorial',wwii),('vietnam-veterans-memorial','Vietnam Veterans Memorial',vietnam),('mlk-memorial','Martin Luther King Jr. Memorial',mlk)]
manifest=[]
for slug,title,fn in items:
 cur=bpy.data.collections.new(slug);bpy.context.scene.collection.children.link(cur);fn()
 # Merge into one mesh / one atlas material for low draw-call export; retain descriptive source objects in blend.
 bpy.ops.object.select_all(action='DESELECT')
 for o in cur.objects:o.select_set(True)
 bpy.context.view_layer.objects.active=next(iter(cur.objects))
 bpy.ops.object.duplicate();copies=list(bpy.context.selected_objects);bpy.ops.object.join();merged=bpy.context.object
 merged.name=slug
 bpy.context.scene.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
 bpy.ops.export_scene.gltf(filepath=str(R/'models'/f'{slug}-diorama.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_materials='EXPORT')
 merged.data.calc_loop_triangles()
 manifest.append({'id':slug,'name':title,'file':f'models/{slug}.glb','diorama':f'models/{slug}-diorama.glb','dioramaTriangles':len(merged.data.loop_triangles),'bytes':(R/'models'/f'{slug}-diorama.glb').stat().st_size,'dimensionsBlender':list(merged.dimensions),'preview':f'previews/{slug}.png'})
 bpy.data.objects.remove(merged,do_unlink=True)
 bpy.ops.object.select_all(action='DESELECT')
 for o in cur.objects:o.select_set(o.get('asset_part')=='architecture')
 bpy.context.view_layer.objects.active=next(o for o in cur.objects if o.select_get())
 bpy.ops.object.duplicate();bpy.ops.object.join();merged=bpy.context.object;merged.name=slug
 bpy.context.scene.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
 bpy.ops.export_scene.gltf(filepath=str(R/'models'/f'{slug}.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True)
 merged.data.calc_loop_triangles();manifest[-1]['triangles']=len(merged.data.loop_triangles);manifest[-1]['bytes']=(R/'models'/f'{slug}.glb').stat().st_size
 bpy.data.objects.remove(merged,do_unlink=True)
 cur.hide_render=True;cur.hide_viewport=True
(R/'manifest.json').write_text(json.dumps({'style':'Pathfindr twilight / painted miniature','units':'stylized miniature units; not survey scale','front':'Blender -Y / glTF +Z','up':'Blender Z / glTF Y','texture':'textures/painted-palette.png','assets':manifest},indent=2))
# Studio separate from every export.
cur=bpy.data.collections.new('STUDIO');bpy.context.scene.collection.children.link(cur)
floor=box('Studio floor',(0,0,-.78),(200,200,.25),2,.0)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=24
scene.cycles.use_denoising=True
scene.world.color=(.15,.15,.15)
scene.render.resolution_x=900;scene.render.resolution_y=900;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
for loc,power,size,color in [((-10,-12,19),2300,10,(1,.84,.72)),((8,-2,14),1700,9,(.65,.87,1)),((0,10,15),2300,8,(.91,.72,1))]:
 bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.data.energy=power;o.data.shape='DISK';o.data.size=size;o.data.color=color;o.rotation_euler=(Vector((0,0,2))-o.location).to_track_quat('-Z','Y').to_euler()
 bpy.context.collection.objects.unlink(o);cur.objects.link(o)
bpy.ops.object.camera_add(location=(15,-23,18));cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO';cam.data.lens=50
bpy.context.collection.objects.unlink(cam);cur.objects.link(cam)
bpy.ops.wm.save_as_mainfile(filepath=str(R/'washington-dc.blend'))
for i,(slug,title,fn) in enumerate(items):
 c=bpy.data.collections[slug];c.hide_render=False;c.hide_viewport=False
 height=manifest[i]['dimensionsBlender'][2];target=Vector((0,0,max(1.2,height*.31)))
 cam.location=target+Vector((14,-23,17));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
 cam.data.ortho_scale=max(manifest[i]['dimensionsBlender'][0]*1.37,manifest[i]['dimensionsBlender'][1]*1.3,height*1.7)
 scene.render.filepath=str(R/'previews'/f'{slug}.png');bpy.ops.render.render(write_still=True)
 c.hide_render=True;c.hide_viewport=True
 print('FINISHED',slug,flush=True)
# Save curated asset library with all ten arranged in a grid, studio ready for a wide overview.
for i,(slug,title,fn) in enumerate(items):
 c=bpy.data.collections[slug];c.hide_render=False;c.hide_viewport=False
 offset=Vector(((i%5-2)*22,(i//5)*22,0))
 for o in c.objects:o.location+=offset
cam.location=(49,-75,88);target=Vector((0,10,1));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=120
scene.render.resolution_x=1800;scene.render.resolution_y=1050
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   area.spaces.active.shading.type='SOLID';area.spaces.active.shading.color_type='TEXTURE';area.spaces.active.region_3d.view_perspective='CAMERA'
bpy.ops.wm.save_as_mainfile(filepath=str(R/'washington-dc.blend'))
print('PACK_COMPLETE',flush=True)
