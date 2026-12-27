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
for (const quality of [55, 65]) await mkdir(path.join(root, `q${quality}`), { recursive: true });

let sourceBytes = 0;
for (const source of sources) {
  await copyFile(source, path.join(root, "originals", source));
  const before = await stat(source);
  sourceBytes += before.size;
  for (const quality of [55, 65]) {
    const output = path.join(root, `q${quality}`, source.replace(/\.png$/i, ".webp"));
    await sharp(source)
      .rotate()
      .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
      .webp({ quality, effort: 6, alphaQuality: 90 })
      .toFile(output);
    const after = await stat(output);
    console.log(JSON.stringify({ source, quality, sourceBytes: before.size, optimizedBytes: after.size, savedBytes: before.size - after.size }));
  }
}
console.log(JSON.stringify({ totalSourceBytes: sourceBytes }));
