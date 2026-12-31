"""Install the pinned MPFB extension ZIP into Blender's user extension repository."""
import os, bpy, sys
zip_path = os.environ.get("MPFB_EXTENSION_ZIP", "/tmp/mpfb2-extension.zip")
if not os.path.isfile(zip_path):
    raise RuntimeError("MPFB extension ZIP missing: " + zip_path)
repos = bpy.context.preferences.extensions.repos
repo = next((r for r in repos if r.module == "user_default"), None)
if repo is None:
    raise RuntimeError("Blender user_default extension repository is unavailable: " +
                       ", ".join(getattr(r, "module", "?") for r in repos))
print("MPFB_INSTALL_REPO", repo.module, repo.directory)
result = bpy.ops.extensions.package_install_files(
    filepath=zip_path,
    repo=repo.module,
    enable_on_install=True,
    overwrite=True,
)
print("MPFB_INSTALL_RESULT", result)
if "FINISHED" not in result:
    raise RuntimeError("Blender did not finish installing the MPFB extension")
try:
    bpy.ops.preferences.addon_enable(module="io_anim_bvh")
except Exception as exc:
    print("BVH_ADDON_ENABLE_WARNING", str(exc))
if not hasattr(bpy.ops.import_anim, "bvh"):
    raise RuntimeError("Blender's bundled BVH importer is unavailable")
print("BVH_IMPORTER_ENABLED")
bpy.ops.wm.save_userpref()
