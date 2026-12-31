import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";

const targetUrl = process.env.STUDENTHUBHELP_HOMEPAGE_URL || "https://studenthubhelp.in/";
const output = path.resolve("assets/cinematic/homepage-screen.webp");
fs.mkdirSync(path.dirname(output), { recursive: true });

const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"]
});
try {
  const page = await browser.newPage({
    viewport: { width: 420, height: 756 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true
  });
  const failures = [];
  page.on("pageerror", (error) => failures.push(error.message));
  const response = await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (!response?.ok()) throw new Error("Public Homepage returned HTTP " + (response?.status() ?? "no response"));
  await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
  await page.evaluate(async () => {
    const visibleImages = [...document.images].filter((image) => {
      const rect = image.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < window.innerHeight;
    });
    const decodeVisible = Promise.all(visibleImages.map((image) => image.decode().catch(() => {})));
    await Promise.race([
      Promise.all([document.fonts.ready.catch(() => {}), decodeVisible]),
      new Promise((resolve) => window.setTimeout(resolve, 2500))
    ]);
  });
  await page.waitForTimeout(1200);
  const png = await page.screenshot({ type: "png", fullPage: false, animations: "disabled" });
  await sharp(png).resize(420, 756, { fit: "fill" }).webp({ quality: 90, effort: 6 }).toFile(output);
  const stat = fs.statSync(output);
  if (stat.size > 350 * 1024) throw new Error("Homepage phone capture exceeds 350 KB: " + stat.size);
  if (failures.length) console.warn("Homepage browser errors during capture:", failures.join(" | "));
  console.log("REAL_HOMEPAGE_CAPTURE=" + output);
  console.log("REAL_HOMEPAGE_CAPTURE_BYTES=" + stat.size);
  console.log("REAL_HOMEPAGE_CAPTURE_URL=" + targetUrl);
} finally {
  await browser.close();
}
