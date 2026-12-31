import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.resolve("assets/cinematic");
const bin = process.env.GLTF_TRANSFORM_BIN || "/tmp/gltf-transform/node_modules/.bin/gltf-transform";
if (!fs.existsSync(bin)) throw new Error("gltf-transform CLI is not installed at " + bin);
const files = ["hostel-entry.glb", "hostel-room.glb", "student.glb", "phone.glb"];

for (const name of files) {
  const input = path.join(root, name);
  const output = path.join(root, name.replace(".glb", ".optimized.glb"));
  if (!fs.existsSync(input)) throw new Error("Missing GLB before optimization: " + input);
  const before = fs.statSync(input).size;
  execFileSync(bin, [
    "optimize", input, output,
    "--compress", "meshopt",
    "--meshopt-level", "medium",
    "--simplify", "false",
    "--palette", "false",
    "--texture-compress", "webp",
    "--texture-size", "1024",
    "--flatten", "false",
    "--join", "false",
    "--instance", "false"
  ], { stdio: "inherit" });
  execFileSync(bin, ["validate", output], { stdio: "inherit" });
  const after = fs.statSync(output).size;
  if (after <= before) {
    fs.renameSync(output, input);
    console.log(name + ": " + before + " -> " + after + " bytes (" +
      (100 * (before - after) / Math.max(1, before)).toFixed(1) + "% smaller)");
  } else {
    fs.unlinkSync(output);
    console.log(name + ": kept original (" + before + " bytes; optimized " + after + " bytes)");
  }
}
