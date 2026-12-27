import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const CATEGORY = "(hostel|tiffin|library|cafe|bookstore)";
const BANNER = CATEGORY + "-banner\\.png";

function applyCss(value) {
  let output = value;
  output = output.replace(new RegExp("url\\(([\"']?)(/?)" + BANNER + "\\1\\)", "gi"), (_match, _quote, _slash, category) =>
    'image-set(url("/assets/optimized/avif45/' + category + '-banner.avif") type("image/avif"), url("/assets/optimized/q50/' + category + '-banner.webp") type("image/webp"), url("/' + category + '-banner.png") type("image/png"))');
  output = output.replace(/url\((["']?)(hostel|tiffin|library|cafe|bookstore)herobanner\.jpg\1\)/gi, (_match, _quote, category) =>
    'image-set(url("/' + category + 'herobanner.webp") type("image/webp"), url("' + category + 'herobanner.jpg") type("image/jpeg"))');
  return output;
}

function applyImageMarkup(tag) {
  let output = tag;
  output = output.replace(/(\bsrc\s*=\s*["'])\/?logo\.png(?:\?[^"']*)?(["'])/i, '$1/logo-optimized.webp$2');
  output = output.replace(new RegExp("(\\bsrc\\s*=\\s*[\"'])(/?)" + BANNER + "([\"'])", "i"), (_match, prefix, _slash, category, suffix) =>
    prefix + "/assets/optimized/q50/" + category + "-banner.webp" + suffix);
  output = output.replace(new RegExp("this\\.src\\s*=\\s*(['\"])(/?)" + BANNER + "\\1", "gi"), (_match, _quote, _slash, category) =>
    "this.src='/assets/optimized/q50/" + category + "-banner.webp'");
  output = output.replace(/this\.src\s*=\s*(['"])\/?logo\.png\1/gi, "this.src='/logo-optimized.webp'");
  return output;
}

function applyScript(value) {
  let output = value;
  output = output.replace(new RegExp("([\"'])(/?)" + BANNER + "\\1", "gi"), (_match, quote, _slash, category) =>
    quote + "/assets/optimized/q50/" + category + "-banner.webp" + quote);
  output = output.replace(/this\.src\s*=\s*(['"])\/?logo\.png\1/gi, "this.src='/logo-optimized.webp'");
  return output;
}

const tracked = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split(/\r?\n/).filter(Boolean);
let changed = 0, logoRefs = 0, bannerRefs = 0, heroRefs = 0;
for (const file of tracked) {
  if (file === "service-worker.js" || file === "js/homepage.js" ||
      file === "scripts/optimize-static-images.mjs" || file === "scripts/apply-static-image-variants.mjs" ||
      file.startsWith("tests/") || file.startsWith(".github/")) continue;
  if (!/\.(html|css|js|mjs)$/i.test(file)) continue;

  const source = await readFile(file, "utf8");
  let output = source;
  const extension = path.extname(file).toLowerCase();

  if (extension === ".html") {
    output = output.replace(/<img\b[^>]*>/gi, (tag) => {
      const next = applyImageMarkup(tag);
      if (next !== tag) {
        if (/logo-optimized\.webp/.test(next) && /logo\.png/.test(tag)) logoRefs++;
        if (/assets\/optimized\/q50\//.test(next) && /-banner\.png/.test(tag)) bannerRefs++;
      }
      return next;
    });
    output = output.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (block) => {
      const openingTag = block.slice(0, block.indexOf(">"));
      return /application\/ld\+json/i.test(openingTag) ? block : applyScript(block);
    });
    output = output.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, (block) => {
      const next = applyCss(block);
      if (next !== block) heroRefs++;
      return next;
    });
    output = applyCss(output);
  } else if (extension === ".css") {
    output = applyCss(output);
  } else {
    output = applyScript(output);
  }

  if (output !== source) {
    await writeFile(file, output);
    changed++;
  }
}
console.log(JSON.stringify({ filesScanned: tracked.length, filesChanged: changed, logoImageRefsUpdated: logoRefs, categoryBannerImageRefsUpdated: bannerRefs, cssHeroImageSetsUpdated: heroRefs }));
