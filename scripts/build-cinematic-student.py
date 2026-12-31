"""Build a first rigged StudentHubHelp hostel student + phone prototype in Blender 4.2.
Uses MPFB 2.0.18 (GPL-3.0-or-later software) and optional CC0 MakeHuman asset packs.
This is a production prototype; visual review is still required before acceptance.
"""
import os, sys, math, json, zipfile, bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "production", "cinematic")
os.makedirs(OUT, exist_ok=True)
ASSET_DIR = os.environ.get("MPFB_ASSET_PACK_DIR", "/tmp/mpfb-packs")
BLEND_OUT = os.path.join(OUT, "studenthubhelp-student-prototype.blend")
PREVIEW_OUT = os.path.join(OUT, "student-character-preview.png")

if not any(name.endswith(".mpfb") or name == "mpfb" for name in sys.modules):
    raise RuntimeError("MPFB 2.0.18 extension is not enabled in this Blender runtime")

def dynamic_import(package_suffix, symbol):
    import importlib
    for module_name in list(sys.modules):
        if module_name.endswith(package_suffix):
            module = importlib.import_module(module_name)
            if hasattr(module, symbol):
                return getattr(module, symbol)
    raise RuntimeError("MPFB service not found: " + package_suffix + "." + symbol)

HumanService = dynamic_import("mpfb.services.humanservice", "HumanService")
AssetService = dynamic_import("mpfb.services.assetservice", "AssetService")
HumanObjectProperties = dynamic_import("mpfb.entities.objectproperties", "HumanObjectProperties")
LocationService = dynamic_import("mpfb.services.locationservice", "LocationService")
RigService = dynamic_import("mpfb.services.rigservice", "RigService")
AnimationService = dynamic_import("mpfb.services.animationservice", "AnimationService")

# Install the downloaded CC0 asset packs into MPFB's user data directory.
user_data = LocationService.get_user_data()
os.makedirs(user_data, exist_ok=True)
for filename in sorted(os.listdir(ASSET_DIR)):
    if not filename.endswith(".zip"):
        continue
    archive = os.path.join(ASSET_DIR, filename)
    with zipfile.ZipFile(archive) as zf:
        root = os.path.realpath(user_data)
        for member in zf.infolist():
            target = os.path.realpath(os.path.join(user_data, member.filename))
            if not (target == root or target.startswith(root + os.sep)):
                raise RuntimeError("Unsafe asset archive path: " + member.filename)
        zf.extractall(user_data)
    print("INSTALLED_CC0_ASSET_PACK=" + filename)
AssetService.update_all_asset_lists()

# Preserve the already-built original environment and create dedicated export collections.
scene = bpy.context.scene
student_col = bpy.data.collections.get("SHH_Student") or bpy.data.collections.new("SHH_Student")
phone_col = bpy.data.collections.get("SHH_Phone") or bpy.data.collections.new("SHH_Phone")
if scene.collection.children.get(student_col.name) is None:
    scene.collection.children.link(student_col)
if scene.collection.children.get(phone_col.name) is None:
    scene.collection.children.link(phone_col)

before = set(bpy.data.objects)
human = HumanService.create_human()
# South Asian appearance target blend; this is a fictional character design choice.
for key, value in (("african", 0.0), ("asian", 0.72), ("caucasian", 0.28), ("gender", 0.0), ("age", 0.08)):
    try:
        HumanObjectProperties.set_value(key, value, entity_reference=human)
    except Exception as exc:
        print("OPTIONAL_MACRO_TARGET_SKIPPED", key, str(exc))
try:
    target_service = dynamic_import("mpfb.services.targetservice", "TargetService")
    target_service.reapply_macro_details(human)
except Exception as exc:
    print("MACRO_REAPPLY_WARNING", str(exc))

# Apply a natural male skin from the selected CC0 skins pack.
def choose_asset(paths, terms):
    candidates = [str(p) for p in paths]
    if not candidates:
        return None
    lowered = [(p, os.path.basename(p).lower()) for p in candidates]
    for term_group in terms:
        hits = [p for p, name in lowered if all(term in name for term in term_group)]
        if hits:
            return sorted(hits)[0]
    return sorted(candidates)[0]

skin_paths = [p for p in AssetService.list_mhmat_assets("skins")
              if "female" not in os.path.basename(str(p)).lower()]
skin_path = choose_asset(skin_paths, [
    ("bronze", "male"), ("young", "asian", "male"), ("middleage", "asian", "male"),
    ("young", "male"), ("middleage", "male"), ("male",)
])
if skin_path:
    HumanService.set_character_skin(skin_path, human, skin_type="GAMEENGINE")
    print("STUDENT_SKIN=" + os.path.basename(skin_path))
else:
    print("WARNING: no CC0 skin file found; using MPFB base skin material")

# Add a game-engine-compatible rig before clothing and accessories.
rig = HumanService.add_builtin_rig(human, "game_engine")
if not rig or rig.type != "ARMATURE":
    rigs = [o for o in bpy.data.objects if o.type == "ARMATURE" and o not in before]
    if not rigs:
        raise RuntimeError("MPFB did not create an armature")
    rig = rigs[-1]
rig.name = "Student_Rig"
human.name = "Student_Body"

# Add selected CC0 hair, shirt, trousers and shoes after rigging.
asset_plan = [
    ("eyes", "Eyes", [("low-poly",), ("brown",)]),
    ("eyebrows", "Eyebrows", [("eyebrow001",)]),
    ("eyelashes", "Eyelashes", [("eyelashes04",), ("eyelashes01",)]),
    ("teeth", "Teeth", [("teeth_base",)]),
    ("hair", "Hair", [("short02",), ("short01",), ("short",), ("male",)]),
    ("clothes", "Clothes", [("tshirt",), ("t-shirt",), ("shirt",), ("male",)]),
    ("clothes", "Clothes", [("pants",), ("trouser",)]),
    ("clothes", "Clothes", [("shoe",), ("sneaker",)]),
]
used_paths = set()
eye_asset_added = False
for subdir, asset_type, terms in asset_plan:
    paths = AssetService.list_mhclo_assets(subdir)
    available = [p for p in paths if str(p) not in used_paths]
    asset_path = choose_asset(available, terms)
    if asset_path:
        try:
            HumanService.add_mhclo_asset(asset_path, human, asset_type=asset_type,
                                         material_type="GAMEENGINE")
            used_paths.add(asset_path)
            if asset_type == "Eyes": eye_asset_added = True
            print("STUDENT_ASSET=" + asset_type + ":" + os.path.basename(asset_path))
        except Exception as exc:
            print("OPTIONAL_ASSET_WARNING", asset_path, str(exc))

# Move every MPFB-created object into the student export collection.
created = set(bpy.data.objects) - before
for obj in created:
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    student_col.objects.link(obj)

# Place the student on the hostel bed. Front direction is -Y (toward the camera path).
rig.location = (-1.85, 13.65, 1.0)
rig.rotation_euler.z = 0.0
bpy.context.view_layer.update()

# Load an official CC0 natural sitting pose from the MakeHuman Poses 01 pack.
def pose_bone(name, axis, angle):
    bone = rig.pose.bones.get(name)
    if not bone:
        print("POSE_BONE_NOT_FOUND", name)
        return
    bone.rotation_mode = "XYZ"
    setattr(bone.rotation_euler, axis, angle)

rig_type = RigService.identify_rig(rig)
preferred_pose = os.environ.get("SHH_STUDENT_POSE", "anrico_sitting03")
pose_candidates = list(dict.fromkeys([
    preferred_pose,
    "anrico_sitting03",
    "anrico_sitting02",
    "anrico_sitting04",
    "callharvey3d_sittingdefault",
    "callharvey3d_sittingnatural",
    "anrico_sitting07",
    "anrico_sitting10",
    "sweetan008_sitting-pose",
    "mindfront_sitting_in_armchair_holding_wine_glass",
    "milkman_sit_01a"
]))
pose_file = None
pose_extension = None
pose_pack_files = []
for walk_root, _, walk_files in os.walk(user_data):
    pose_pack_files.extend(os.path.join(walk_root, name) for name in walk_files if name.lower().endswith((".bvh", ".json")))
print("POSE_PACK_FILES=" + ",".join(sorted(os.path.basename(name) for name in pose_pack_files)[:80]))
for candidate in pose_candidates:
    for walk_root, _, walk_files in os.walk(user_data):
        for extension in (".bvh", ".json"):
            expected = candidate + extension
            if expected in walk_files:
                pose_file = os.path.join(walk_root, expected)
                pose_extension = extension
                break
        if pose_file:
            break
    if pose_file:
        break
if pose_file is None:
    raise RuntimeError("No CC0 sitting pose file found in downloaded Poses 01 pack under " + user_data)
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = None
if pose_extension == ".bvh":
    if not hasattr(bpy.ops.import_anim, "bvh"):
        raise RuntimeError("Blender BVH importer was not enabled before applying sitting pose")
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = None
    bpy.ops.import_anim.bvh(filepath=pose_file, axis_forward="Y", axis_up="Z", rotate_mode="XYZ")
    source_rig = bpy.context.object
    if not source_rig or source_rig.type != "ARMATURE":
        raise RuntimeError("BVH import did not create a source armature")
    source_action = source_rig.animation_data.action if source_rig.animation_data else None
    if source_action:
        frame_start, frame_end = [int(round(v)) for v in source_action.frame_range]
    else:
        frame_start = frame_end = scene.frame_current
    bone_map = {
        "root": "root",
        "spine03": "spine_03",
        "spine04": "spine_02",
        "spine05": "spine_01",
        "neck01": "neck", "head": "head",
        "clavicle.L": "clavicle_l", "clavicle.R": "clavicle_r",
        "upperarm01.L": "upperarm_l", "upperarm01.R": "upperarm_r",
        "lowerarm01.L": "lowerarm_l", "lowerarm01.R": "lowerarm_r",
        "wrist.L": "hand_l", "wrist.R": "hand_r",
        "thigh.L": "thigh_l", "thigh.R": "thigh_r",
        "upperleg01.L": "thigh_l", "upperleg01.R": "thigh_r",
        "calf.L": "calf_l", "calf.R": "calf_r",
        "lowerleg01.L": "calf_l", "lowerleg01.R": "calf_r",
        "ankle.L": "foot_l", "ankle.R": "foot_r",
        "foot.L": "foot_l", "foot.R": "foot_r"
    }
    best_frame = frame_start
    best_score = -1.0
    for frame in range(frame_start, frame_end + 1):
        scene.frame_set(frame)
        score = 0.0
        for bone_name in ("thigh.L", "thigh.R", "upperleg01.L", "upperleg01.R", "calf.L", "calf.R", "lowerleg01.L", "lowerleg01.R"):
            source_bone = source_rig.pose.bones.get(bone_name)
            if source_bone:
                rot = source_bone.rotation_euler
                score += abs(rot.x) + abs(rot.y) + abs(rot.z)
        if score > best_score:
            best_score, best_frame = score, frame
    scene.frame_set(best_frame)
    print("BVH_SOURCE_FRAME", best_frame, "RANGE", frame_start, frame_end, "SIT_SCORE", round(best_score, 4))
    root_source_bone = source_rig.pose.bones.get("root")
    if root_source_bone:
        print("BVH_ROOT_LOCATION", tuple(round(v, 4) for v in root_source_bone.location))
    print("BVH_SOURCE_BONES", ",".join(bone.name for bone in source_rig.pose.bones))
    print("BVH_LEG_BONES", ",".join(bone.name for bone in source_rig.pose.bones if any(token in bone.name.lower() for token in ("leg", "thigh", "calf", "hip", "ankle", "foot"))))
    for source_name in ("thigh.L", "thigh.R", "upperleg01.L", "upperleg01.R", "calf.L", "calf.R", "lowerleg01.L", "lowerleg01.R", "upperarm01.L", "lowerarm01.L", "wrist.L"):
        source_bone = source_rig.pose.bones.get(source_name)
        if source_bone:
            print("BVH_SOURCE_ROT", source_name, tuple(round(v, 4) for v in source_bone.rotation_euler))
    # Match source bone rolls by mapped names before copying rotations to the MPFB game-engine rig.
    bpy.context.view_layer.objects.active = source_rig
    bpy.ops.object.mode_set(mode="EDIT")
    source_rolls = {bone.name: bone.roll for bone in source_rig.data.edit_bones}
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    target_edit_bones = rig.data.edit_bones
    for source_name, target_name in bone_map.items():
        source_roll = source_rolls.get(source_name)
        target_edit = target_edit_bones.get(target_name)
        if source_roll is not None and target_edit:
            target_edit.roll = source_roll
    bpy.ops.object.mode_set(mode="POSE")
    copied_pose_bones = []
    for source_name, target_name in bone_map.items():
        source_bone = source_rig.pose.bones.get(source_name)
        target_bone = rig.pose.bones.get(target_name)
        if source_bone and target_bone:
            target_bone.rotation_mode = "XYZ"
            target_bone.rotation_euler = source_bone.rotation_euler.copy()
            target_bone.location = source_bone.location.copy()
            copied_pose_bones.append(source_name + "->" + target_name)
    print("BVH_MAPPED_BONES", ",".join(copied_pose_bones))
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.data.objects.remove(source_rig, do_unlink=True)
else:
    with open(pose_file, "r", encoding="utf-8") as pose_stream:
        seated_pose = json.load(pose_stream)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="POSE")
    RigService.set_pose_from_dict(rig, seated_pose, from_rest_pose=True)
    bpy.ops.object.mode_set(mode="OBJECT")
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.context.view_layer.update()
for debug_bone in ("thigh_l", "calf_l", "upperarm_l", "lowerarm_l"):
    debug_pose_bone = rig.pose.bones.get(debug_bone)
    if debug_pose_bone:
        print("STUDENT_POSE_ROT", debug_bone, tuple(round(v, 4) for v in debug_pose_bone.rotation_euler))
print("STUDENT_POSE=" + os.path.basename(pose_file))
print("STUDENT_RIG_TYPE=" + rig_type)

# The chosen CC0 sitting pose has one arm tucked behind the torso; mirror the forward phone-supporting arm.
for source_name, target_name in (("clavicle_l", "clavicle_r"), ("upperarm_l", "upperarm_r"), ("lowerarm_l", "lowerarm_r"), ("hand_l", "hand_r")):
    source_bone = rig.pose.bones.get(source_name)
    target_bone = rig.pose.bones.get(target_name)
    if source_bone and target_bone:
        source_rotation = source_bone.rotation_euler
        target_bone.rotation_mode = "XYZ"
        target_bone.rotation_euler = source_rotation.copy()
        print("STUDENT_MIRRORED_PHONE_ARM", source_name, "->", target_name)

# Tint the human body material slots; MPFB's material names are not guaranteed to include the source skin filename. MPFB's material names are not guaranteed to include the source skin filename.
body_materials = [material for material in human.data.materials if material]
print("STUDENT_BODY_MATERIALS=" + ",".join(material.name for material in body_materials))
for skin_material in body_materials:
    if any(token in skin_material.name.lower() for token in ("eye", "teeth", "mouth", "hair", "tongue")):
        continue
    if not skin_material.use_nodes or not skin_material.node_tree:
        continue
    principled = next((node for node in skin_material.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
    if not principled:
        continue
    base_socket = principled.inputs.get("Base Color")
    incoming = next((link for link in skin_material.node_tree.links if link.to_socket == base_socket), None)
    if incoming:
        source_socket = incoming.from_socket
        tint = skin_material.node_tree.nodes.new("ShaderNodeMixRGB")
        tint.name = "StudentHubHelp warm bronze skin tint"
        tint.blend_type = "MULTIPLY"
        tint.inputs[0].default_value = 1.0
        tint.inputs[2].default_value = (0.68, 0.50, 0.38, 1.0)
        skin_material.node_tree.links.remove(incoming)
        skin_material.node_tree.links.new(source_socket, tint.inputs[1])
        skin_material.node_tree.links.new(tint.outputs["Color"], base_socket)
    else:
        base_socket.default_value = (0.52, 0.34, 0.24, 1.0)
    skin_material.diffuse_color = (0.52, 0.34, 0.24, 1.0)
    print("STUDENT_SKIN_TINT=" + skin_material.name)

# Replace the MakeHuman short-hair placeholder material with a dark natural student hairstyle color.
for hair_object in bpy.data.objects:
    if not hasattr(hair_object.data, "materials"):
        continue
    for slot_index, hair_material in enumerate(list(hair_object.data.materials)):
        if not hair_material or "short02" not in hair_material.name.lower():
            continue
        dark_hair = bpy.data.materials.get("StudentHubHelp dark brown hair") or bpy.data.materials.new("StudentHubHelp dark brown hair")
        dark_hair.use_nodes = True
        hair_bsdf = next((node for node in dark_hair.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
        if hair_bsdf:
            hair_bsdf.inputs["Base Color"].default_value = (0.025, 0.014, 0.007, 1.0)
            hair_bsdf.inputs["Roughness"].default_value = 0.72
        hair_object.data.materials[slot_index] = dark_hair
        print("STUDENT_HAIR_REPLACED", hair_object.name, "->", dark_hair.name)

# Lower the student's gaze toward the phone while retaining the natural seated pose.
pose_bone("neck", "x", 0.08)
pose_bone("head", "x", 0.24)
pose_bone("head", "z", -0.10)
bpy.context.view_layer.update()

# Put the phone exactly between the posed hands, slightly forward toward the camera.
bpy.context.view_layer.update()
left_hand = rig.matrix_world @ rig.pose.bones["hand_l"].matrix
right_hand = rig.matrix_world @ rig.pose.bones["hand_r"].matrix
print("PHONE_HAND_POSITIONS", tuple(round(v, 4) for v in left_hand.translation), tuple(round(v, 4) for v in right_hand.translation))
phone_center = right_hand.translation.copy()
phone_center.y -= 0.045
phone_center.z += 0.015
print("PHONE_CENTER_FROM_POSE=" + str(tuple(round(v, 4) for v in phone_center)))

# Lightly curl the fingers; PhoneScroll animates the right index finger independently.
for side in ("l", "r"):
    for finger in ("middle_01_", "ring_01_", "pinky_01_"):
        pose_bone(finger + side, "y", 0.12)
    pose_bone("thumb_01_" + side, "z", 0.10)
pose_bone("index_01_r", "y", 0.14)
bpy.context.view_layer.update()

def material(name, color, metallic=0.0, roughness=0.5, emission=None):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = roughness
    if emission:
        p.inputs["Emission Color"].default_value = (*emission, 1)
        p.inputs["Emission Strength"].default_value = 0.35
    return m

# Add simple custom eye geometry as a fallback if no separate eye asset pack is included.
def add_eye(name, location, scale, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    student_col.objects.link(obj)
    head = rig.pose.bones.get("head")
    if head:
        world = obj.matrix_world.copy()
        obj.parent = rig
        obj.parent_type = "BONE"
        obj.parent_bone = "head"
        obj.matrix_world = world
    return obj

if not eye_asset_added:
    eye_white = material("Student eye ivory", (0.82, 0.78, 0.69), 0.0, 0.28)
    eye_iris = material("Student dark brown iris", (0.12, 0.045, 0.018), 0.0, 0.26)
    eye_pupil = material("Student pupil", (0.008, 0.006, 0.005), 0.0, 0.16)
    for side, x in (("L", -1.85 - 0.041), ("R", -1.85 + 0.041)):
        add_eye("Student_Eye_White_" + side, (x, 13.525, 1.72), (0.026, 0.013, 0.018), eye_white)
        add_eye("Student_Eye_Iris_" + side, (x, 13.510, 1.72), (0.011, 0.006, 0.012), eye_iris)
        add_eye("Student_Eye_Pupil_" + side, (x, 13.503, 1.72), (0.005, 0.003, 0.007), eye_pupil)

# Phone body and separate UV screen plane; screen texture is replaced by a real Homepage capture later.
phone_black = material("Phone graphite aluminium", (0.018, 0.022, 0.026), 0.72, 0.24)
screen_mat = material("Phone screen placeholder - replace with live Homepage capture",
                      (0.025, 0.075, 0.065), 0.0, 0.2, (0.02, 0.12, 0.085))
bpy.ops.mesh.primitive_cube_add(size=1, location=phone_center)
phone = bpy.context.object
phone.name = "Phone_Body"
phone.dimensions = (0.090, 0.010, 0.170)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
phone.data.materials.append(phone_black)
bev = phone.modifiers.new("Precision rounded phone edges", "BEVEL")
bev.width = 0.006
bev.segments = 5
phone.modifiers.new("Phone weighted normals", "WEIGHTED_NORMAL")
for old in list(phone.users_collection): old.objects.unlink(phone)
phone_col.objects.link(phone)

bpy.ops.mesh.primitive_plane_add(size=1, location=(phone_center.x, phone_center.y - 0.006, phone_center.z), rotation=(math.pi/2, 0, 0))
screen = bpy.context.object
screen.name = "Phone_Screen"
screen.dimensions = (0.082, 0.162, 0)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
screen.data.materials.append(screen_mat)
for old in list(screen.users_collection): old.objects.unlink(screen)
phone_col.objects.link(screen)

# Parent phone to the character rig, not the wrist, so the display remains camera-facing while fingers animate.
for obj in (phone, screen):
    world = obj.matrix_world.copy()
    obj.parent = rig
    obj.parent_type = "OBJECT"
    obj.matrix_world = world

# Keyed ambient actions live on separate NLA strips so the website scroll never drives them.
rig.animation_data_create()
def make_action(name, bone_name, component, values):
    bone = rig.pose.bones.get(bone_name)
    if not bone:
        print("ANIMATION_BONE_NOT_FOUND", name, bone_name)
        return
    bone.rotation_mode = "XYZ"
    action = bpy.data.actions.new(name)
    rig.animation_data.action = action
    for frame, value in values:
        bone.rotation_euler[component] = value
        bone.keyframe_insert(data_path="rotation_euler", index=component, frame=frame, group=bone_name)
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, action)
    strip.name = name
    strip.action_frame_start = 1
    strip.action_frame_end = 60
    strip.frame_end = 60
    strip.blend_type = "REPLACE"
    strip.extrapolation = "NOTHING"
    rig.animation_data.action = None

make_action("Breathing", "spine_03", 0, [(1, -0.10), (30, -0.075), (60, -0.10)])
make_action("PhoneScroll", "index_01_r", 1, [(1, 0.24), (18, 0.31), (34, 0.24), (48, 0.29), (60, 0.24)])
make_action("HandIdle", "hand_l", 2, [(1, -0.015), (30, 0.025), (60, -0.015)])

# Make room light part of the room GLB export collection as well as its lighting collection.
room_col = bpy.data.collections.get("SHH_HostelRoom")
entry_col = bpy.data.collections.get("SHH_HostelEntry")
corridor_col = bpy.data.collections.get("SHH_Corridor")
if room_col:
    key_light = bpy.data.objects.get("Room_Key_Light")
    if key_light and key_light.name not in room_col.objects:
        room_col.objects.link(key_light)
if entry_col and corridor_col:
    for obj in corridor_col.objects:
        if obj.name not in entry_col.objects:
            entry_col.objects.link(obj)

# Dedicated character review camera, keeping the original environment camera intact.
cam_data = bpy.data.cameras.new("Student character review camera")
cam = bpy.data.objects.new("Student character review camera", cam_data)
scene.collection.objects.link(cam)
cam.location = (-1.85, 11.1, 2.0)
cam.rotation_euler = (Vector((-1.85, 13.45, 1.5)) - cam.location).to_track_quat("-Z", "Y").to_euler()
cam_data.lens = 70
old_camera = scene.camera
scene.camera = cam
scene.render.engine = "BLENDER_EEVEE_NEXT"
scene.eevee.taa_render_samples = 48
scene.render.resolution_x = 1000
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100
scene.render.filepath = PREVIEW_OUT
scene.view_settings.view_transform = "AgX"
scene["SHH_student_status"] = "mpfb-rigged-student-prototype"
scene["SHH_student_note"] = "First rigged student prototype; seated pose and visual realism require review."
scene["SHH_asset_provenance"] = "MPFB 2.0.18 GPL-3.0-or-later software; downloaded MakeHuman CC0 asset packs where used; original StudentHubHelp scene geometry."
# Pack MPFB/MakeHuman CC0 texture assets so the source .blend remains portable.
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
if os.environ.get("SKIP_STUDENT_PREVIEW_RENDER") != "1":
    bpy.ops.render.render(write_still=True)
else:
    print("STUDENT_PREVIEW_RENDER_SKIPPED_FOR_SEPARATE_QA_RENDER")
print("STUDENT_BLEND=" + BLEND_OUT)
print("STUDENT_PREVIEW=" + PREVIEW_OUT)
print("STUDENT_RIG=" + rig.name)
print("STUDENT_COLLECTION_OBJECTS=" + str(len(student_col.all_objects)))
print("PHONE_COLLECTION_OBJECTS=" + str(len(phone_col.all_objects)))
