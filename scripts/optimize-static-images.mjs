import sharp from "sharp";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";

const sources = [
  "hostel-banner.png",
  "tiffin-banner.png",
  "library-banner.png",
  "cafe-banner.png",
  "bookstore-banner.png",
];
const outputDir = "assets/optimized";
await mkdir(outputDir, { recursive: true });

let sourceBytes = 0, optimizedBytes = 0;
for (const source of sources) {
  const output = path.join(outputDir, source.replace(/\.png$/i, ".webp"));
  await sharp(source).rotate().webp({ quality: 82, effort: 6, alphaQuality: 90 }).toFile(output);
  const [before, after] = await Promise.all([stat(source), stat(output)]);
  sourceBytes += before.size;
  optimizedBytes += after.size;
  console.log(JSON.stringify({ source, output, sourceBytes: before.size, optimizedBytes: after.size, savedBytes: before.size - after.size }));
}
console.log(JSON.stringify({ sourceBytes, optimizedBytes, savedBytes: sourceBytes - optimizedBytes, savedPercent: Number(((1 - optimizedBytes / sourceBytes) * 100).toFixed(1)) }));
