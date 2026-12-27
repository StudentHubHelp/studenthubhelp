import sharp from "sharp";
import { mkdir, copyFile, stat } from "node:fs/promises";
import path from "node:path";

const sources = [
  "hostel-banner.png",
  "tiffin-banner.png",
  "library-banner.png",
  "cafe-banner.png",
  "bookstore-banner.png",
];
const root = "assets/optimized";
await mkdir(path.join(root, "originals"), { recursive: true });
for (const quality of [50, 60]) await mkdir(path.join(root, `q${quality}`), { recursive: true });
for (const quality of [45, 55]) await mkdir(path.join(root, `avif${quality}`), { recursive: true });

let sourceBytes = 0;
for (const source of sources) {
  await copyFile(source, path.join(root, "originals", source));
  const before = await stat(source);
  sourceBytes += before.size;
  for (const quality of [50, 60]) {
    const output = path.join(root, `q${quality}`, source.replace(".png", ".webp"));
    await sharp(source)
      .rotate()
      .resize({ width: 800, height: 800, fit: "inside", withoutEnlargement: true })
      .webp({ quality, effort: 6, alphaQuality: 90, smartSubsample: true })
      .toFile(output);
    const after = await stat(output);
    console.log(JSON.stringify({ source, quality, sourceBytes: before.size, optimizedBytes: after.size, savedBytes: before.size - after.size }));
  }
  for (const quality of [45, 55]) {
    const output = path.join(root, `avif${quality}`, source.replace(".png", ".avif"));
    await sharp(source)
      .rotate()
      .resize({ width: 800, height: 800, fit: "inside", withoutEnlargement: true })
      .avif({ quality, effort: 6, chromaSubsampling: "4:2:0" })
      .toFile(output);
    const after = await stat(output);
    console.log(JSON.stringify({ source, format: "avif", quality, sourceBytes: before.size, optimizedBytes: after.size, savedBytes: before.size - after.size }));
  }
}
console.log(JSON.stringify({ totalSourceBytes: sourceBytes }));
