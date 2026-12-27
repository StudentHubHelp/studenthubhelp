import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const CATEGORY = "(hostel|tiffin|library|cafe|bookstore)";
const BANNER = CATEGORY + "-banner\\.png";
const categories = ["hostel", "tiffin", "library", "cafe", "bookstore"];

function insideImageSet(source, index) {
  const stack = [];
  for (let i = 0; i < index; i++) {
    if (source[i] === "(") {
      const functionName = source.slice(0, i).match(/([a-z-]+)\s*$/i)?.[1]?.toLowerCase() || "";
      stack.push(functionName);
    } else if (source[i] === ")") {
      stack.pop();
    }
  }
  return stack.includes("image-set");
}

function replaceOutsideImageSet(source, regex, build) {
  return source.replace(regex, (...args) => {
    const offset = args[args.length - 2];
    if (insideImageSet(source, offset)) return args[0];
    return build(...args.slice(0, -2));
  });
}

function flattenGeneratedImageSets(value) {
  let output = value;
  for (const category of categories) {
    const avif = '/assets/optimized/avif45/' + category + '-banner.avif';
    const webp = '/assets/optimized/q50/' + category + '-banner.webp';
    const png = '/' + category + '-banner.png';
    const good = 'image-set(url("' + avif + '") type("image/avif"), url("' + webp + '") type("image/webp"), url("' + png + '") type("image/png"))';
    const bad = 'image-set(url("' + avif + '") type("image/avif"), url("' + webp + '") type("image/webp"), image-set(url("' + avif + '") type("image/avif"), url("' + webp + '") type("image/webp"), url("' + png + '") type("image/png")) type("image/png"))';
    output = output.split(bad).join(good);

    const heroWebp = '/' + category + 'herobanner.webp';
    const heroJpg = category + 'herobanner.jpg';
    const goodHero = 'image-set(url("' + heroWebp + '") type("image/webp"), url("' + heroJpg + '") type("image/jpeg"))';
    const badHero = 'image-set(url("' + heroWebp + '") type("image/webp"), image-set(url("' + heroWebp + '") type("image/webp"), url("' + heroJpg + '") type("image/jpeg")) type("image/jpeg"))';
    output = output.split(badHero).join(goodHero);
  }
  return output;
}

function applyCss(value) {
  let output = flattenGeneratedImageSets(value);
  output = replaceOutsideImageSet(output, new RegExp("url\\(([\"']?)(/?)" + BANNER + "\\1\\)", "gi"), (_match, _quote, _slash, category) =>
    'image-set(url("/assets/optimized/avif45/' + category + '-banner.avif") type("image/avif"), url("/assets/optimized/q50/' + category + '-banner.webp") type("image/webp"), url("/' + category + '-banner.png") type("image/png"))');
  output = replaceOutsideImageSet(output, /url\((["']?)(hostel|tiffin|library|cafe|bookstore)herobanner\.jpg\1\)/gi, (_match, _quote, category) =>
    'image-set(url("/' + category + 'herobanner.webp") type("image/webp"), url("' + category + 'herobanner.jpg") type("image/jpeg"))');
  return output;
}

function applyImageMarkup(tag) {
  let output = tag;
  output = output.replace(/loading="lazy\\s+decoding="async"/gi, 'loading="lazy" decoding="async"');
  output = output.replace(/decoding="async"(?=\\s*<(?:strong|span|div|h[1-6]|p|a)\\b)/gi, 'decoding="async">');
  output = output.replace(/decoding="async"(?=[A-Za-z])/gi, 'decoding="async">');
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
  output = output.replace(/\|\|\s*(['"])\/?logo\.png\1/gi, "||'/logo-optimized.webp'");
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
