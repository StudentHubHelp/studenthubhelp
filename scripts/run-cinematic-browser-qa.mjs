import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = process.cwd();
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".webp": "image/webp",
  ".png": "image/png"
};
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
  const target = path.resolve(root, "." + pathname);
  if (!target.startsWith(root + path.sep) && target !== root) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  fs.stat(target, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404).end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": mime[path.extname(target)] || "application/octet-stream" });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(target).pipe(res);
  });
});
await new Promise((resolve) => server.listen(4173, "127.0.0.1", resolve));

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pY8AAAAASUVORK5CYII=",
  "base64"
);
const browser = await chromium.launch({
  headless: true,
  args: ["--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
});
const errors = [];
const hasRealHomepageCapture = fs.existsSync("assets/cinematic/homepage-screen.webp");
const routeScreen = async (page) => {
  if (hasRealHomepageCapture) return;
  await page.route("**/assets/cinematic/homepage-screen.webp", async (route) => {
    if (route.request().method() === "HEAD") {
      await route.fulfill({ status: 200, headers: { "content-type": "image/png" } });
    } else {
      await route.fulfill({ status: 200, body: png, contentType: "image/png" });
    }
  });
};
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

try {
  const desktop = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  desktop.on("pageerror", (error) => errors.push("pageerror: " + error.message));
  desktop.on("console", (message) => {
    if (message.type() === "warning" || message.type() === "error") errors.push("console: " + message.text());
  });
  desktop.on("requestfailed", (request) => errors.push("requestfailed: " + request.url() + " :: " + (request.failure()?.errorText || "unknown")));
  await desktop.emulateMedia({ reducedMotion: "no-preference" });
  await routeScreen(desktop);
  await desktop.goto("http://127.0.0.1:4173/tests/cinematic-harness.html", { waitUntil: "domcontentloaded" });
  const preflight = await desktop.evaluate(async () => {
    const files = ["hostel-entry.glb", "hostel-room.glb", "student.glb", "phone.glb", "homepage-screen.webp"];
    const assets = await Promise.all(files.map(async (file) => {
      try {
        const response = await fetch("/assets/cinematic/" + file, { method: "HEAD", cache: "no-cache" });
        return { file, status: response.status, ok: response.ok };
      } catch (error) {
        return { file, error: String(error), ok: false };
      }
    }));
    return { reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches, assets };
  });
  console.log("CINEMATIC_PREFLIGHT=" + JSON.stringify(preflight));
  assert(!preflight.reducedMotion, "Desktop browser unexpectedly prefers reduced motion.");
  assert(preflight.assets.every((asset) => asset.ok), "Cinematic asset HEAD checks failed: " + JSON.stringify(preflight.assets));
  await desktop.waitForSelector(".shh-cinematic-intro", { timeout: 30000 }).catch(async (error) => {
    throw new Error("Cinematic host was not created. Preflight=" + JSON.stringify(preflight) +
      "; browser diagnostics=" + errors.join(" | ") + "; wait=" + error.message);
  });
  await desktop.waitForFunction(() => document.documentElement.classList.contains("shh-cinematic-active"), null, { timeout: 30000 }).catch(async (error) => {
    const hostState = await desktop.locator(".shh-cinematic-intro").evaluate((el) => ({
      progress: el.dataset.progress || null,
      clips: el.dataset.animationClips || null,
      textureLoaded: el.dataset.screenTextureLoaded || null,
      hostConnected: el.isConnected
    })).catch(() => null);
    throw new Error("Cinematic intro did not initialize. Host=" + JSON.stringify(hostState) +
      "; browser diagnostics=" + errors.join(" | ") + "; wait=" + error.message);
  });
  await desktop.evaluate(() => window.scrollTo(0, 900));
  await desktop.waitForTimeout(350);
  const progress1 = await desktop.locator(".shh-cinematic-intro").evaluate((el) => Number(el.dataset.progress || 0));
  const frames1 = await desktop.locator(".shh-cinematic-intro").evaluate((el) => Number(el.dataset.ambientFrames || 0));
  await desktop.waitForFunction(() => document.querySelector(".shh-cinematic-intro")?.dataset.screenTextureLoaded === "true", null, { timeout: 20000 }).catch(async (error) => {
    const hostState = await desktop.locator(".shh-cinematic-intro").evaluate((el) => ({
      progress: el.dataset.progress || null,
      clips: el.dataset.animationClips || null,
      textureLoaded: el.dataset.screenTextureLoaded || null
    })).catch(() => null);
    throw new Error("Phone screen texture did not initialize. Host=" + JSON.stringify(hostState) +
      "; browser diagnostics=" + errors.join(" | ") + "; wait=" + error.message);
  });
  const clips = await desktop.locator(".shh-cinematic-intro").evaluate((el) => (el.dataset.animationClips || "").split(","));
  for (const clip of ["Breathing", "PhoneScroll", "HandIdle"]) assert(clips.includes(clip), "Missing ambient clip: " + clip);
  assert(progress1 > 0.02, "Scroll did not advance the cinematic timeline.");
  await desktop.waitForTimeout(700);
  const progress2 = await desktop.locator(".shh-cinematic-intro").evaluate((el) => Number(el.dataset.progress || 0));
  const frames2 = await desktop.locator(".shh-cinematic-intro").evaluate((el) => Number(el.dataset.ambientFrames || 0));
  assert(Math.abs(progress2 - progress1) < 0.002, "Master timeline drifted after scroll stopped.");
  assert(frames2 > frames1, "Ambient rendering did not continue while scroll was stopped.");
  await desktop.evaluate(() => window.scrollTo(0, 250));
  await desktop.waitForTimeout(300);
  const progress3 = await desktop.locator(".shh-cinematic-intro").evaluate((el) => Number(el.dataset.progress || 0));
  assert(progress3 < progress2, "Scrolling upward did not reverse the master timeline.");
  await desktop.getByRole("button", { name: /skip intro/i }).click();
  await desktop.waitForFunction(() => !document.querySelector(".shh-cinematic-intro"), null, { timeout: 5000 });
  assert(!(await desktop.locator("html").evaluate((el) => el.classList.contains("shh-cinematic-active"))),
    "Skip did not restore the underlying page.");
  await desktop.close();

  const reduced = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 1366, height: 768 } });
  await routeScreen(reduced);
  await reduced.goto("http://127.0.0.1:4173/tests/cinematic-harness.html", { waitUntil: "domcontentloaded" });
  await reduced.waitForTimeout(900);
  assert(await reduced.locator(".shh-cinematic-intro").count() === 0,
    "Reduced-motion preference did not bypass the intro.");
  await reduced.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  mobile.on("pageerror", (error) => errors.push("mobile pageerror: " + error.message));
  mobile.on("console", (message) => {
    if (message.type() === "warning" || message.type() === "error") errors.push("mobile console: " + message.text());
  });
  await mobile.emulateMedia({ reducedMotion: "no-preference" });
  await routeScreen(mobile);
  await mobile.goto("http://127.0.0.1:4173/tests/cinematic-harness.html", { waitUntil: "domcontentloaded" });
  await mobile.waitForSelector(".shh-cinematic-intro", { timeout: 30000 });
  const skipBox = await mobile.getByRole("button", { name: /skip intro/i }).boundingBox();
  assert(skipBox && skipBox.x >= 0 && skipBox.y >= 0 && skipBox.x + skipBox.width <= 390,
    "Mobile skip control is outside the viewport.");
  await mobile.getByRole("button", { name: /skip intro/i }).click();
  await mobile.waitForFunction(() => !document.querySelector(".shh-cinematic-intro"), { timeout: 5000 });
  await mobile.close();

  const actualErrors = [];
  const actual = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  actual.on("pageerror", (error) => actualErrors.push(error.message));
  await actual.emulateMedia({ reducedMotion: "no-preference" });
  await actual.goto("http://127.0.0.1:4173/index.html", { waitUntil: "domcontentloaded" });
  await actual.waitForSelector(".shh-cinematic-intro", { timeout: 30000 });
  await actual.waitForFunction(() => document.documentElement.classList.contains("shh-cinematic-active"), null, { timeout: 30000 });
  await actual.waitForFunction(() => document.querySelector(".shh-cinematic-intro")?.dataset.screenTextureLoaded === "true", null, { timeout: 20000 });
  await actual.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await actual.waitForFunction(() => !document.querySelector(".shh-cinematic-intro"), null, { timeout: 20000 });
  await actual.waitForFunction(() => window.scrollY <= 2, null, { timeout: 5000 });
  const revealedHomepage = await actual.evaluate(() => ({
    header: Boolean(document.querySelector("header")),
    main: Boolean(document.querySelector("main")),
    scrollY: window.scrollY,
    title: document.title
  }));
  assert(revealedHomepage.header && revealedHomepage.main && revealedHomepage.scrollY <= 2,
    "Actual Homepage DOM was not revealed at the top after the cinematic timeline: " + JSON.stringify(revealedHomepage));
  assert(actualErrors.length === 0, "Actual Homepage JavaScript errors: " + actualErrors.join(" | "));
  await actual.close();

  assert(errors.length === 0, "Browser page errors: " + errors.join(" | "));
  console.log("CINEMATIC_BROWSER_QA_PASS: scroll lock, reverse scroll, independent ambient frames, skip, reduced motion, mobile skip and real Homepage DOM reveal.");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
