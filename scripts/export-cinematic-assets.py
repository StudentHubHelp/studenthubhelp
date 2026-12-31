import os
import sys
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "assets", "cinematic")
os.makedirs(OUT, exist_ok=True)

COLLECTION_EXPORTS = {
    "SHH_HostelEntry": "hostel-entry.glb",
    "SHH_HostelRoom": "hostel-room.glb",
    "SHH_Student": "student.glb",
    "SHH_Phone": "phone.glb",
}
REQUIRED_OBJECTS = {
    "SHH_HostelEntry": {"Gate_Left", "Gate_Right"},
    "SHH_HostelRoom": {"Room_Key_Light"},
    "SHH_Student": {"Student_Rig"},
    "SHH_Phone": {"Phone_Screen"},
}
REQUIRED_CLIPS = {"Breathing", "PhoneScroll", "HandIdle"}

def fail(message):
    print("CINEMATIC EXPORT ERROR: " + message)
    sys.exit(1)

scene = bpy.context.scene
for collection_name, filename in COLLECTION_EXPORTS.items():
    collection = bpy.data.collections.get(collection_name)
    if collection is None:
        fail("Missing collection: " + collection_name)
    names = {obj.name for obj in collection.all_objects}
    missing = REQUIRED_OBJECTS[collection_name] - names
    if missing:
        fail(f"{collection_name} missing required objects: {', '.join(sorted(missing))}")
    if collection_name == "SHH_Student":
        actions = {action.name for action in bpy.data.actions}
        missing_clips = REQUIRED_CLIPS - actions
        if missing_clips:
            fail("Missing student animation actions: " + ", ".join(sorted(missing_clips)))

    bpy.ops.object.select_all(action="DESELECT")
    for obj in collection.all_objects:
        obj.select_set(True)
    active = next(iter(collection.all_objects), None)
    if active is None:
        fail("Empty collection: " + collection_name)
    bpy.context.view_layer.objects.active = active
    output = os.path.join(OUT, filename)
    bpy.ops.export_scene.gltf(
        filepath=output,
        export_format="GLB",
        use_selection=True,
        export_animations=(collection_name == "SHH_Student"),
        export_nla_strips=(collection_name == "SHH_Student"),
        export_force_sampling=(collection_name == "SHH_Student"),
        export_frame_step=1,
        export_lights=True,
        export_apply=False,
    )
    if not os.path.isfile(output) or os.path.getsize(output) == 0:
        fail("Export did not create " + output)
    print(f"EXPORTED {output} ({os.path.getsize(output)} bytes)")

print("CINEMATIC EXPORT COMPLETE")
