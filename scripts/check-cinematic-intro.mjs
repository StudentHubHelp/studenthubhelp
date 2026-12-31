import fs from "node:fs";
import path from "node:path";

const manifestPath = "docs/cinematic-asset-manifest.json";
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const moduleSource = fs.readFileSync("js/cinematic-intro.js", "utf8");
const cssSource = fs.readFileSync("assets/css/cinematic-intro.css", "utf8");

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
  const localPath = path.join("public", asset.path.replace(/^\//, ""));
  if (!fs.existsSync(localPath)) {
    console.log(`PENDING ASSET: ${asset.path}`);
  }
}

for (const token of ["ScrollTrigger", "Breathing", "PhoneScroll", "Phone_Screen", "prefers-reduced-motion", "Skip intro"]) {
  assert(moduleSource.includes(token), `Controller is missing required contract: ${token}`);
}
assert(cssSource.includes(".shh-cinematic-skip:focus-visible"), "Skip button needs a visible keyboard focus state.");
assert(cssSource.includes("prefers-reduced-motion"), "CSS must support reduced motion.");

console.log("Cinematic intro manifest, scene progression, controller contract and accessibility checks passed.");
console.log("Production activation remains blocked until all required licensed GLB/screen assets exist and visual QA passes.");
