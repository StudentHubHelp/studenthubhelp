import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const manifestPath = "docs/cinematic-asset-manifest.json";
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const moduleSource = fs.readFileSync("js/cinematic-intro.js", "utf8");
const cssSource = fs.readFileSync("assets/css/cinematic-intro.css", "utf8");
const browserQaSource = fs.readFileSync("scripts/run-cinematic-browser-qa.mjs", "utf8");
const harnessSource = fs.readFileSync("tests/cinematic-harness.html", "utf8");

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

assert(manifest.experience === "StudentHubHelp Cinematic Opening", "Unexpected manifest identity.");
assert(manifest.visualStyle === "realistic", "Visual style must remain realistic.");
assert(manifest.introFrequency === "every-fresh-homepage-load", "Intro frequency changed.");
assert(manifest.motion.mainTimeline === "scroll-progress", "Main timeline must be scroll-driven.");
assert(manifest.motion.ambientMotionWhileStopped === true, "Ambient motion must continue while scroll is stopped.");

let cursor = 0;
for (const scene of manifest.scenes) {
  assert(scene.from === cursor, `Scene range gap/overlap before ${scene.id}.`);
  assert(scene.to > scene.from, `Invalid range for ${scene.id}.`);
  cursor = scene.to;
}
assert(cursor === 1, "Scene ranges must end at 100%.");

for (const asset of manifest.assets.filter((item) => item.required)) {
  assert(asset.path.startsWith("/assets/cinematic/"), `Unsafe asset path: ${asset.path}`);
  const localPath = path.join(asset.path.replace(/^\//, ""));
  if (!fs.existsSync(localPath)) {
    console.log(`PENDING ASSET: ${asset.path}`);
  }
}

for (const token of ["ScrollTrigger", "Breathing", "PhoneScroll", "Phone_Screen", "prefers-reduced-motion", "Skip intro"]) {
  assert(moduleSource.includes(token), `Controller is missing required contract: ${token}`);
}
assert(cssSource.includes(".shh-cinematic-skip:focus-visible"), "Skip button needs a visible keyboard focus state.");
assert(cssSource.includes("prefers-reduced-motion"), "CSS must support reduced motion.");
assert(moduleSource.includes("scrub: true"), "Scroll timeline must freeze exactly with scroll position.");
assert(!moduleSource.includes("scrub: 0.65"), "Time-smoothed scrub would drift after scrolling stops.");
assert(moduleSource.includes("cameraRig.position.set(0, 1.55, 7.5)"), "Camera must start at the authored glTF gate approach.");
assert(moduleSource.includes("z: -12.55"), "Camera path must reach the student phone in glTF space.");
assert(moduleSource.includes("frameInterval"), "Ambient rendering must be frame-rate capped.");
assert(moduleSource.includes("ambientLight.kill()"), "Ambient tween must stop on skip/completion.");
assert(moduleSource.includes("camera.up.set(0, 1, 0)"), "Runtime camera must use glTF Y-up coordinates.");
assert(moduleSource.includes("gateLeft.rotation, { y:"), "Gate animation must rotate around the exported hinge axis.");

execFileSync(process.execPath, ["--check", "scripts/run-cinematic-browser-qa.mjs"]);
execFileSync(process.execPath, ["--check", "scripts/check-cinematic-glb.mjs"]);
execFileSync(process.execPath, ["--check", "scripts/optimize-cinematic-assets.mjs"]);
execFileSync(process.execPath, ["--check", "scripts/capture-cinematic-homepage-screen.mjs"]);
const optimizerSource = fs.readFileSync("scripts/optimize-cinematic-assets.mjs", "utf8");
assert(optimizerSource.includes('"--flatten", "false"'), "GLB optimization must preserve named node hierarchy.");
assert(optimizerSource.includes('"--join", "false"'), "GLB optimization must preserve rig and gate nodes.");
assert(browserQaSource.includes("Scroll did not advance"), "Browser QA must verify scroll progression.");
assert(browserQaSource.includes("timeline drifted"), "Browser QA must verify exact scroll freeze.");
assert(browserQaSource.toLowerCase().includes("ambient rendering did not continue"), "Browser QA must verify independent ambient motion.");
assert(harnessSource.includes("/js/cinematic-intro.js"), "Isolated browser harness must load the controller.");
assert(fs.existsSync("scripts/check-cinematic-glb.mjs"), "GLB contract validator must be present.");

console.log("Cinematic intro manifest, scene progression, controller contract, browser QA syntax and accessibility checks passed.");
console.log("Production activation remains blocked until all required licensed GLB/screen assets exist and visual QA passes.");
