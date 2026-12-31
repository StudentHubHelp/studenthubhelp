"""Generate an original procedural hostel entrance, corridor and furnished room with Blender 4.2."""
import os, math, bpy
from mathutils import Vector
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),".."))
OUT=os.path.join(ROOT,"production","cinematic"); os.makedirs(OUT,exist_ok=True)
BLEND=os.path.join(OUT,"studenthubhelp-environment-blockout.blend")
PREVIEW=os.path.join(OUT,"hostel-environment-preview.png")
bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
def coll(n):
 c=bpy.data.collections.new(n); scene.collection.children.link(c); return c
entry=coll("SHH_HostelEntry"); corridor=coll("SHH_Corridor"); room=coll("SHH_HostelRoom"); details=coll("SHH_Environment_Details"); rig=coll("SHH_Lighting_Cameras")
def mat(n,c,metal=0,rough=.6,emit=None):
 m=bpy.data.materials.new(n); m.diffuse_color=(*c,1); m.use_nodes=True
 nodes=m.node_tree.nodes; links=m.node_tree.links; p=nodes.get("Principled BSDF")
 p.inputs["Base Color"].default_value=(*c,1); p.inputs["Metallic"].default_value=metal; p.inputs["Roughness"].default_value=rough
 if emit:
  p.inputs["Emission Color"].default_value=(*emit,1); p.inputs["Emission Strength"].default_value=.3
 # Procedural micro-surface variation keeps the original geometry from looking like flat blockout primitives.
 lower=n.lower()
 if "glass" not in lower and "diffuser" not in lower and "emission" not in lower:
  if any(k in lower for k in ("plaster","paint","ivory","cream")): scale,bump_strength=72,.11
  elif any(k in lower for k in ("oak","wood")): scale,bump_strength=9,.14
  elif "stone" in lower: scale,bump_strength=20,.18
  elif any(k in lower for k in ("fabric","linen","sage","blue")): scale,bump_strength=34,.16
  elif any(k in lower for k in ("metal","iron","brass","graphite")): scale,bump_strength=88,.045
  else: scale,bump_strength=42,.08
  texcoord=nodes.new("ShaderNodeTexCoord"); noise=nodes.new("ShaderNodeTexNoise")
  noise.inputs["Scale"].default_value=scale; noise.inputs["Detail"].default_value=3; noise.inputs["Roughness"].default_value=.72
  ramp=nodes.new("ShaderNodeValToRGB")
  ramp.color_ramp.elements[0].color=(*(v*.82 for v in c),1)
  ramp.color_ramp.elements[1].color=(*(min(1,v*1.12) for v in c),1)
  bump_node=nodes.new("ShaderNodeBump"); bump_node.inputs["Strength"].default_value=bump_strength; bump_node.inputs["Distance"].default_value=.012
  links.new(texcoord.outputs["Generated"],noise.inputs["Vector"]); links.new(noise.outputs["Fac"],ramp.inputs["Fac"])
  links.new(ramp.outputs["Color"],p.inputs["Base Color"]); links.new(noise.outputs["Fac"],bump_node.inputs["Height"]); links.new(bump_node.outputs["Normal"],p.inputs["Normal"])
 return m
ivory=mat("Warm ivory plaster",(.72,.66,.53)); cream=mat("Soft cream paint",(.84,.79,.68)); stone=mat("Matte warm stone",(.32,.29,.24)); iron=mat("Forest green gate metal",(.025,.12,.085),.7,.3); green=mat("StudentHub green",(.035,.34,.21),.2,.35); brass=mat("Brushed brass",(.62,.39,.12),.75,.28); oak=mat("Honey oak",(.34,.17,.07)); oak2=mat("Oak edge",(.55,.32,.14)); sage=mat("Muted sage fabric",(.28,.39,.31)); linen=mat("Warm white linen",(.83,.79,.69)); blue=mat("Muted blue bedding",(.12,.25,.32)); black=mat("Graphite",(.025,.03,.032),.3,.3); glass=mat("Blue tinted glass",(.12,.27,.30),.3,.2); glow=mat("Warm diffuser",(.9,.58,.27),0,.3,(1,.5,.2))
def put(o,c):
 for old in list(o.users_collection): old.objects.unlink(o)
 c.objects.link(o); return o
def box(n,loc,dim,m,c,bev=.035):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object; o.name=n; o.dimensions=dim; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); o.data.materials.append(m)
 if bev:
  b=o.modifiers.new("Soft edges","BEVEL"); b.width=bev; b.segments=3; o.modifiers.new("Weighted normals","WEIGHTED_NORMAL")
 return put(o,c)
def cyl(n,loc,r,d,m,c,rot=None):
 bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=r,depth=d,location=loc); o=bpy.context.object; o.name=n; o.data.materials.append(m)
 if rot:o.rotation_euler=rot
 b=o.modifiers.new("Rounded edge","BEVEL"); b.width=.018; b.segments=2; o.modifiers.new("Weighted normals","WEIGHTED_NORMAL"); return put(o,c)
def txt(body,n,loc,size,m,c):
 cu=bpy.data.curves.new(n,"FONT"); cu.body=body; cu.size=size; cu.extrude=.002; o=bpy.data.objects.new(n,cu); c.objects.link(o); o.location=loc; o.rotation_euler=(math.pi/2,0,0); o.data.materials.append(m); return o
# Forecourt and branded gate.
box("Exterior forecourt",(0,-1,-.18),(12,5,.35),stone,entry,.08)
box("Left entry pier",(-3.55,0,2),(.55,.7,4),cream,entry); box("Right entry pier",(3.55,0,2),(.55,.7,4),cream,entry); box("Entry lintel",(0,0,3.85),(7.6,.7,.45),cream,entry)
box("Gate_Left_Panel",(-2.15,.38,1.65),(1.85,.12,3),iron,entry,.07); box("Gate_Right_Panel",(2.15,.38,1.65),(1.85,.12,3),iron,entry,.07)
for side,x0 in (("L",-2.15),("R",2.15)):
 for i in range(7): box(f"Gate {side} bar {i+1}",(x0-.78+i*.26,.27,1.65),(.045,.12,2.75),brass,details,.012)
 box(f"Gate {side} top rail",(x0,.25,3),(1.7,.16,.09),brass,details,.015); box(f"Gate {side} lower rail",(x0,.25,.3),(1.7,.16,.09),brass,details,.015)
box("Brand plaque",(0,-.39,3.35),(2.7,.13,.55),iron,entry,.05)
txt("StudentHubHelp","StudentHubHelp gate lettering",(-1.18,-.47,3.25),.28,linen,details)
txt("STUDENT RESIDENCE","Residence subtitle",(-.82,-.475,3.05),.105,brass,details)
# Hinge pivots are separate named nodes so the runtime can open each gate leaf from its jamb.
def gate_hinge(name, location, prefix):
 bpy.ops.object.empty_add(type="PLAIN_AXES", location=location)
 hinge=bpy.context.object; hinge.name=name; hinge.empty_display_size=.22; put(hinge,entry)
 for obj in list(bpy.context.scene.objects):
  if obj is hinge: continue
  if obj.name == prefix or obj.name.startswith(prefix):
   world=obj.matrix_world.copy(); obj.parent=hinge; obj.matrix_world=world
gate_hinge("Gate_Left",(-3.075,.38,0),"Gate L")
gate_hinge("Gate_Right",(3.075,.38,0),"Gate R")
for panel_name, hinge_name in (("Gate_Left_Panel","Gate_Left"),("Gate_Right_Panel","Gate_Right")):
 obj=bpy.data.objects.get(panel_name); hinge=bpy.data.objects.get(hinge_name)
 if obj and hinge:
  world=obj.matrix_world.copy(); obj.parent=hinge; obj.matrix_world=world
for obj in list(details.objects):
 if obj.name.startswith("Gate L") or obj.name.startswith("Gate R"):
  if obj.name not in entry.objects: entry.objects.link(obj)

# Corridor volume and architectural rhythm.
box("Corridor floor",(0,5,-.02),(7,11,.25),stone,corridor)
box("Corridor left wall",(-3.45,5,1.8),(.25,11,3.6),ivory,corridor); box("Corridor right wall",(3.45,5,1.8),(.25,11,3.6),ivory,corridor); box("Corridor ceiling",(0,5,3.62),(7,11,.22),cream,corridor)
for y in (1,4,7,10):
 for x in (-3.28,3.28): box(f"Wall pilaster {x}-{y}",(x,y,1.8),(.16,.22,3.55),cream,details,.02)
 box(f"Ceiling light housing {y}",(0,y,3.48),(1.1,.32,.08),iron,details,.03); box(f"Ceiling diffuser {y}",(0,y,3.425),(.92,.22,.035),glow,details,.01)
# Room threshold, floor, walls, window.
box("Room doorway left jamb",(-1.45,10.4,1.55),(.18,.22,3.1),oak,room); box("Room doorway right jamb",(1.45,10.4,1.55),(.18,.22,3.1),oak,room); box("Room doorway header",(0,10.4,3.05),(3,.22,.18),oak,room)
box("Room floor",(0,13,0),(7,5.4,.25),oak2,room,.04); box("Room back wall",(0,15.65,1.8),(7,.25,3.6),cream,room); box("Room left wall",(-3.45,13,1.8),(.25,5.5,3.6),ivory,room); box("Room right wall",(3.45,13,1.8),(.25,5.5,3.6),ivory,room); box("Room ceiling",(0,13,3.62),(7,5.5,.22),cream,room)
box("Window recess",(-3.29,13.9,2.15),(.06,2,1.65),black,room,.01); box("Window glass",(-3.245,13.9,2.15),(.035,1.82,1.48),glass,room,.01)
for y in (13.35,13.9,14.45): box(f"Window grille {y}",(-3.2,y,2.15),(.06,.035,1.55),brass,details,.008)
box("Window crossbar",(-3.2,13.9,2.15),(.06,1.9,.035),brass,details,.008); box("Window sill",(-3.12,13.9,1.28),(.32,2.05,.12),oak,room)
# Bed and bedding.
box("Bed frame",(-1.85,13.8,.48),(1.65,3.35,.42),oak,room,.07); box("Bed mattress",(-1.85,13.8,.78),(1.55,3.22,.22),linen,room,.07); box("Folded blue blanket",(-1.85,12.85,.91),(1.52,1.15,.08),blue,room,.025); box("Bed pillow",(-1.85,15,.93),(1,.52,.18),linen,room,.08)
# Study desk, chair, books, lamp and wardrobe.
box("Study desk top",(1.75,14.7,1.05),(1.65,.85,.12),oak2,room,.04)
for x in (1.12,2.38):
 for y in (14.38,15.02): box(f"Desk leg {x}-{y}",(x,y,.52),(.07,.07,1),iron,room,.015)
box("Desk drawer",(1.75,14.7,.83),(1.35,.7,.28),oak,room,.025); box("Study chair seat",(1.75,13.55,.68),(.72,.72,.12),sage,room,.05); box("Study chair back",(1.75,13.22,1.12),(.72,.12,.9),sage,room,.06)
for x in (1.48,2.02):
 for y in (13.28,13.82): box(f"Chair leg {x}-{y}",(x,y,.32),(.045,.045,.62),iron,room,.01)
for i,m in enumerate((green,blue,oak2)): box(f"Study book {i+1}",(1.38,14.55,1.16+i*.065),(.48,.32,.055),m,details,.01)
box("Notebook",(2,14.72,1.13),(.5,.38,.035),linen,details,.01); cyl("Desk lamp base",(2.28,14.48,1.15),.13,.05,black,details); cyl("Desk lamp stem",(2.28,14.48,1.38),.025,.42,brass,details); box("Desk lamp shade",(2.28,14.48,1.6),(.32,.26,.18),iron,details,.06)
box("Wardrobe body",(2.75,11.8,1.55),(1.1,.72,3.1),oak,room,.05); box("Wardrobe left door",(2.48,11.41,1.55),(.5,.05,2.92),oak2,details,.02); box("Wardrobe right door",(3.02,11.41,1.55),(.5,.05,2.92),oak2,details,.02)
for x in (2.67,2.93): cyl(f"Wardrobe handle {x}",(x,11.36,1.55),.035,.08,brass,details,(math.pi/2,0,0))
box("Wall shelf",(1.4,15.45,2.35),(1.5,.32,.09),oak,room,.02); box("Notice board",(0,15.49,2.35),(1.25,.07,.9),oak,room,.02); box("Notice paper",(0,15.445,2.35),(1.05,.025,.7),linen,details,.008)
txt("HOSTEL HOUSE RULES","Notice heading",(-.48,15.425,2.55),.105,green,details); txt("Study - Respect - Rest","Notice copy",(-.48,15.422,2.32),.075,black,details)
# Lived-in hostel details: soft furnishings, daily-use objects and room fixtures.
box("Bed headboard",(-1.85,15.35,1.25),(1.68,.14,.92),oak,room,.075)
box("Bedside rug",(-1.55,13.25,.13),(2.55,3.15,.045),sage,room,.07)
box("Window curtain rod",(-3.08,13.9,3.03),(.07,2.18,.06),brass,details,.025)
for idx,y in enumerate((13.28,14.52)):
 box(f"Window curtain panel {idx+1}",(-3.08,y,2.18),(.09,.58,1.58),sage,details,.045)
 for fold in range(4):
  box(f"Curtain fold {idx+1}-{fold+1}",(-3.015,y-.22+fold*.145,2.18),(.035,.035,1.52),linen,details,.012)
# A school backpack and slippers make the bed area feel occupied without clutter.
box("Student backpack shell",(-2.78,12.32,.43),(.58,.34,.72),sage,details,.14)
box("Student backpack front pocket",(-2.78,12.12,.34),(.42,.055,.32),oak,details,.08)
box("Student backpack top flap",(-2.78,12.13,.72),(.46,.06,.16),oak2,details,.05)
for x in (-2.99,-2.57): box(f"Backpack shoulder strap {x}",(x,12.48,.47),(.055,.35,.58),black,details,.025)
for idx,x in enumerate((-2.05,-1.48)):
 box(f"Hostel slipper {idx+1}",(x,11.98,.055),(.28,.48,.09),black,details,.04)
# Water bottle and pen cup on the study desk.
cyl("Steel water bottle body",(1.15,14.48,1.27),.058,.28,glass,details)
cyl("Steel water bottle cap",(1.15,14.48,1.43),.035,.055,brass,details)
cyl("Pen cup",(2.12,14.9,1.25),.07,.2,iron,details)
for idx,x in enumerate((2.08,2.14,2.19)):
 cyl(f"Study pen {idx+1}",(x,14.9,1.42),.009,.22,brass,details)
# Ceiling fan and wall clock.
cyl("Ceiling fan downrod",(0,13,3.38),.025,.36,brass,room)
cyl("Ceiling fan motor",(0,13,3.17),.12,.18,iron,room)
for idx,angle in enumerate((0,2*math.pi/3,4*math.pi/3)):
 x=.48*math.cos(angle); y=13+.48*math.sin(angle)
 blade=box(f"Ceiling fan blade {idx+1}",(x,y,3.2),(.9,.15,.035),oak2,details,.045); blade.rotation_euler[2]=angle
cyl("Wall clock rim",(2.75,15.47,2.78),.22,.055,brass,details,(math.pi/2,0,0))
cyl("Wall clock face",(2.75,15.435,2.78),.185,.02,linen,details,(math.pi/2,0,0))
box("Wall clock hour hand",(2.75,15.405,2.83),(.018,.02,.11),black,details,.008)
box("Wall clock minute hand",(2.79,15.402,2.78),(.1,.02,.015),black,details,.006)
# A small plant on the shelf softens the room without obscuring the phone/student camera path.
cyl("Shelf plant pot",(1.95,15.25,2.48),.12,.2,oak2,details)
for idx,loc in enumerate(((1.86,15.25,2.72),(1.98,15.25,2.78),(2.05,15.25,2.7))):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=.12,location=loc)
 leaf=bpy.context.object; leaf.name=f"Shelf plant leaf {idx+1}"; leaf.scale=(.55,.28,1.5); leaf.data.materials.append(green); put(leaf,details)

# Lights and camera.
def area(n,loc,power,color,size,target):
 d=bpy.data.lights.new(n,"AREA"); d.energy=power; d.color=color; d.shape="DISK"; d.size=size; o=bpy.data.objects.new(n,d); rig.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-o.location).to_track_quat("-Z","Y").to_euler(); return o
area("Entry daylight",(0,-4,7),900,(1,.83,.66),7,(0,5,1)); area("Corridor practical",(0,5,3.2),260,(1,.72,.48),3,(0,7,0)); area("Room_Key_Light_Studio",(.8,14.5,3.15),420,(1,.78,.56),2.8,(0,13,.5))
# glTF KHR_lights_punctual does not support Blender AREA lights. Keep the soft
# area source for the Blender render, and export a small POINT light with the
# exact runtime contract name so Three.js can animate its intensity.
room_key_data=bpy.data.lights.new("Room_Key_Light_Runtime","POINT"); room_key_data.energy=65; room_key_data.color=(1,.78,.56); room_key_data.shadow_soft_size=.9
room_key_obj=bpy.data.objects.new("Room_Key_Light",room_key_data); rig.objects.link(room_key_obj); room_key_obj.location=(.8,14.5,3.15)
area("Window fill",(-2.9,13.8,2.8),180,(.55,.72,1),2, (0,13.5,1))
cd=bpy.data.cameras.new("Environment review camera"); cam=bpy.data.objects.new("Environment review camera",cd); rig.objects.link(cam); cam.location=(0,-7.5,2.55); cam.rotation_euler=(Vector((0,11,1.55))-cam.location).to_track_quat("-Z","Y").to_euler(); cd.lens=25; scene.camera=cam
scene.render.engine="BLENDER_EEVEE_NEXT"; scene.eevee.taa_render_samples=32; scene.render.resolution_x=1600; scene.render.resolution_y=900; scene.render.resolution_percentage=100; scene.render.image_settings.file_format="PNG"; scene.render.filepath=PREVIEW; scene.world.color=(.055,.055,.055); scene.view_settings.view_transform="AgX"; cd.dof.use_dof=False
scene.frame_start=1; scene.frame_end=240; scene.render.fps=30
scene["SHH_environment_status"]="original-procedural-environment-detailed-review"; scene["SHH_quality_note"]="Original procedural architecture with PBR micro-surface materials and lived-in hostel props; final photorealistic quality review still required."
bpy.ops.wm.save_as_mainfile(filepath=BLEND)
if os.environ.get("SKIP_PREVIEW_RENDER") != "1":
 bpy.ops.render.render(write_still=True)
else:
 print("ENVIRONMENT_PREVIEW_RENDER_SKIPPED_FOR_STUDENT_ASSET_BUILD")
print("ENVIRONMENT_BLEND="+BLEND); print("ENVIRONMENT_PREVIEW="+PREVIEW); print("ENVIRONMENT_OBJECTS="+str(len(bpy.data.objects)))
