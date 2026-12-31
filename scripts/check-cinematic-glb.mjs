import fs from "node:fs";
import path from "node:path";

const base = "assets/cinematic";
function readGlb(file) {
  const bytes = fs.readFileSync(file);
  if (bytes.toString("ascii", 0, 4) !== "glTF") throw new Error(file + " is not a GLB file.");
  if (bytes.readUInt32LE(4) !== 2) throw new Error(file + " is not glTF 2.0.");
  const jsonLength = bytes.readUInt32LE(12);
  const jsonType = bytes.readUInt32LE(16);
  if (jsonType !== 0x4e4f534a) throw new Error(file + " has no JSON GLB chunk.");
  const document = JSON.parse(bytes.toString("utf8", 20, 20 + jsonLength).replace(/\0+$/g, "").trim());
  return { bytes, document };
}
function assertNames(file, required) {
  const { bytes, document } = readGlb(file);
  const names = new Set((document.nodes || []).map((node) => node.name).filter(Boolean));
  for (const name of required) {
    if (!names.has(name)) throw new Error(file + " is missing required node: " + name);
  }
  return { bytes, document, names };
}
const entry = assertNames(path.join(base, "hostel-entry.glb"), ["Gate_Left", "Gate_Right", "Gate_Left_Panel", "Gate_Right_Panel"]);
const room = assertNames(path.join(base, "hostel-room.glb"), ["Room_Key_Light"]);
const student = assertNames(path.join(base, "student.glb"), ["Student_Rig", "Student_Body"]);
const phone = assertNames(path.join(base, "phone.glb"), ["Phone_Body", "Phone_Screen"]);
const runtimeLight = room.document.nodes.find((node) => node.name === "Room_Key_Light");
if (!runtimeLight?.extensions?.KHR_lights_punctual) {
  throw new Error("Room_Key_Light must export as a glTF punctual light (POINT/SPOT/DIRECTIONAL), not an unsupported Blender AREA light.");
}
if (!(room.document.extensionsUsed || []).includes("KHR_lights_punctual")) {
  throw new Error("room GLB must declare KHR_lights_punctual for the runtime room light.");
}
const animationNames = new Set((student.document.animations || []).map((clip) => clip.name));
for (const name of ["Breathing", "PhoneScroll", "HandIdle"]) {
  if (!animationNames.has(name)) throw new Error("student.glb is missing animation clip: " + name);
}
const phoneNode = phone.document.nodes.find((node) => node.name === "Phone_Screen");
const screenMesh = phone.document.meshes?.[phoneNode.mesh];
if (!screenMesh?.primitives?.some((primitive) => primitive.attributes?.TEXCOORD_0 !== undefined)) {
  throw new Error("Phone_Screen must have UV coordinates for the live Homepage texture.");
}
const files = ["hostel-entry.glb", "hostel-room.glb", "student.glb", "phone.glb"];
const sizes = Object.fromEntries(files.map((name) => [name, fs.statSync(path.join(base, name)).size]));
const totalBytes = Object.values(sizes).reduce((sum, size) => sum + size, 0);
if (sizes["hostel-entry.glb"] > 3 * 1024 * 1024) {
  throw new Error("Initial gate/corridor GLB exceeds the 3 MB mobile budget.");
}
if (totalBytes > 8 * 1024 * 1024) {
  throw new Error("Total optional GLB payload exceeds the 8 MB budget: " + totalBytes);
}
console.log("CINEMATIC_GLB_CONTRACT_PASS", JSON.stringify({
  nodes: { entry: [...entry.names], room: [...room.names], student: [...student.names], phone: [...phone.names] },
  animations: [...animationNames],
  sizes,
  totalBytes
}, null, 2));
