/* StudentHubHelp cinematic intro controller.
 * This module is intentionally not wired into index.html until the approved,
 * licensed GLB assets and Homepage screen preview are available.
 */
const ASSET_BASE = "/assets/cinematic/";
const REQUIRED_ASSETS = [
  "hostel-entry.glb",
  "hostel-room.glb",
  "student.glb",
  "phone.glb",
  "homepage-screen.webp"
];
const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
let cleanupCurrent = null;

function assetUrl(name) {
  return new URL(name, new URL(ASSET_BASE, window.location.origin)).href;
}

async function assetsReady() {
  const checks = await Promise.all(REQUIRED_ASSETS.map(async (name) => {
    try {
      const response = await fetch(assetUrl(name), { method: "HEAD", cache: "no-cache" });
      return response.ok;
    } catch {
      return false;
    }
  }));
  return checks.every(Boolean);
}

function createHost() {
  const host = document.createElement("section");
  host.id = "shh-cinematic-intro";
  host.className = "shh-cinematic-intro";
  host.setAttribute("aria-label", "StudentHubHelp cinematic introduction");
  host.innerHTML = `
    <div class="shh-cinematic-stage" aria-hidden="true">
      <canvas class="shh-cinematic-canvas"></canvas>
      <div class="shh-cinematic-screen-preview"></div>
      <div class="shh-cinematic-vignette"></div>
    </div>
    <p class="shh-cinematic-hint" aria-hidden="true">Scroll to enter</p>
  `;
  const skip = document.createElement("button");
  skip.className = "shh-cinematic-skip";
  skip.type = "button";
  skip.setAttribute("aria-label", "Skip intro");
  skip.innerHTML = 'Skip intro <span aria-hidden="true">↗</span>';
  host._skipButton = skip;
  document.body.append(host, skip);
  return host;
}

function revealHomepage(host) {
  if (!host || !host.isConnected) return;
  host._skipButton?.remove();
  host.classList.add("is-revealing");
  window.setTimeout(() => {
    const root = document.documentElement;
    const previousScrollBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    host.remove();
    root.classList.remove("shh-cinematic-active");
    root.scrollTop = 0;
    document.body.scrollTop = 0;
    window.scrollTo(0, 0);
    window.requestAnimationFrame(() => {
      root.scrollTop = 0;
      document.body.scrollTop = 0;
      window.scrollTo(0, 0);
      root.style.scrollBehavior = previousScrollBehavior;
    });
  }, 220);
}

async function start() {
  if (reducedMotion?.matches || !document.body || cleanupCurrent) return;
  // Never block the actual Homepage while optional cinematic assets are absent.
  if (!(await assetsReady())) return;

  const host = createHost();
  const canvas = host.querySelector("canvas");
  const skip = host._skipButton;
  let renderer;
  let disposed = false;
  let mixers = [];
  let clock;
  let ScrollTrigger;
  let gsap;
  let scene;
  let camera;
  let cameraRig;
  let gateLeft;
  let gateRight;
  let screen;
  let roomLight;
  let trigger;
  let ambientLight;
  let lastRenderAt = 0;
  const frameInterval = window.innerWidth < 700 ? 1000 / 30 : 1000 / 45;

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (trigger) trigger.kill(true);
    if (ambientLight) ambientLight.kill();
    host._skipButton?.remove();
    if (renderer) {
      renderer.setAnimationLoop(null);
      renderer.dispose();
      renderer.domElement?.remove();
    }
    mixers = [];
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", visibility);
    cleanupCurrent = null;
  };

  const finish = () => {
    dispose();
    revealHomepage(host);
  };

  // Keep Skip usable while Three.js and the GLB files are still loading.
  skip.addEventListener("click", finish, { once: true });

  const failOpen = () => {
    dispose();
    host.remove();
    document.documentElement.classList.remove("shh-cinematic-active");
  };

  const resize = () => {
    if (!renderer || !camera) return;
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    camera.aspect = width / height;
    camera.fov = width < 700 ? 48 : 42;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 700 ? 1.25 : 1.75));
  };

  const visibility = () => {
    if (!renderer) return;
    if (document.hidden) renderer.setAnimationLoop(null);
    else renderer.setAnimationLoop(render);
  };

  try {
    const [THREE, gltfModule, gsapModule, triggerModule, meshoptModule] = await Promise.all([
      import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js"),
      import("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js"),
      import("https://cdn.jsdelivr.net/npm/gsap@3.12.5/index.js"),
      import("https://cdn.jsdelivr.net/npm/gsap@3.12.5/ScrollTrigger.js"),
      import("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js")
    ]);
    if (disposed || !host.isConnected) return;
    gsap = gsapModule.gsap || gsapModule.default;
    ScrollTrigger = triggerModule.ScrollTrigger;
    gsap.registerPlugin(ScrollTrigger);

    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: window.innerWidth > 700,
      powerPreference: "low-power"
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    cameraRig = new THREE.Group();
    cameraRig.add(camera);
    scene.add(cameraRig);
    clock = new THREE.Clock();
    // The GLB scene contract places the entry gate on the negative-Z camera path.
    camera.up.set(0, 1, 0);
    cameraRig.position.set(0, 1.55, 7.5);
    const lookQuaternion = (eye, target) => {
      const matrix = new THREE.Matrix4();
      matrix.lookAt(eye, target, new THREE.Vector3(0, 1, 0));
      return new THREE.Quaternion().setFromRotationMatrix(matrix);
    };
    cameraRig.quaternion.copy(lookQuaternion(
      cameraRig.position, new THREE.Vector3(0, 1.55, -13)
    ));

    const loader = new gltfModule.GLTFLoader();
    loader.setMeshoptDecoder(meshoptModule.MeshoptDecoder);
    const [entry, room, student, phone] = await Promise.all([
      loader.loadAsync(assetUrl("hostel-entry.glb")),
      loader.loadAsync(assetUrl("hostel-room.glb")),
      loader.loadAsync(assetUrl("student.glb")),
      loader.loadAsync(assetUrl("phone.glb"))
    ]);

    [entry.scene, room.scene, student.scene, phone.scene].forEach((model) => scene.add(model));
    const find = (name) => scene.getObjectByName(name);
    gateLeft = find("Gate_Left");
    gateRight = find("Gate_Right");
    screen = find("Phone_Screen");
    roomLight = find("Room_Key_Light");
    if (!gateLeft || !gateRight || !screen || !roomLight || !find("Student_Rig")) {
      throw new Error("Cinematic GLB node contract is incomplete.");
    }

    const screenTexture = await new THREE.TextureLoader().loadAsync(assetUrl("homepage-screen.webp"));
    if (disposed || !host.isConnected) return;
    screenTexture.colorSpace = THREE.SRGBColorSpace;
    screen.material = new THREE.MeshBasicMaterial({ map: screenTexture, toneMapped: false });
    host.dataset.screenTextureLoaded = "true";

    const studentRig = find("Student_Rig");
    const clips = [...(student.animations || []), ...(room.animations || [])];
    const ambientNames = new Set(["Breathing", "PhoneScroll", "HandIdle", "CurtainIdle"]);
    const ambientClips = clips.filter((clip) => ambientNames.has(clip.name));
    const requiredClips = ["Breathing", "PhoneScroll", "HandIdle"];
    const missingClips = requiredClips.filter((name) => !ambientClips.some((clip) => clip.name === name));
    if (missingClips.length) {
      throw new Error("Student GLB is missing ambient clips: " + missingClips.join(", "));
    }
    host.dataset.animationClips = ambientClips.map((clip) => clip.name).join(",");
    const mixer = new THREE.AnimationMixer(student.scene);
    ambientClips.forEach((clip) => mixer.clipAction(clip).play());
    mixers.push(mixer);

    resize();
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", visibility);
    document.documentElement.classList.add("shh-cinematic-active");

    const initial = {
      position: cameraRig.position.clone(),
      rotation: cameraRig.rotation.clone(),
      gateLeft: gateLeft.rotation.y,
      gateRight: gateRight.rotation.y,
      screenScale: screen.scale.clone(),
      lightIntensity: roomLight.intensity
    };

    const phoneQuaternion = lookQuaternion(
      new THREE.Vector3(-1.35, 1.55, -11.8),
      new THREE.Vector3(-1.85, 1.42, -13.02)
    );
    const timeline = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: host,
        start: "top top",
        end: () => "+=" + Math.round(window.innerHeight * (window.innerWidth < 700 ? 4.8 : 5.8)),
        scrub: true,
        pin: true,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: (self) => { host.dataset.progress = self.progress.toFixed(4); },
        onLeave: finish
      }
    });
    trigger = timeline.scrollTrigger;

    timeline
      .to(gateLeft.rotation, { y: initial.gateLeft + 1.18, duration: 0.15 }, 0)
      .to(gateRight.rotation, { y: initial.gateRight - 1.18, duration: 0.15 }, 0)
      .to(cameraRig.position, { x: 0, y: 1.55, z: 1.2, duration: 0.35 }, 0.05)
      .to(cameraRig.position, { x: 0, y: 1.55, z: -8.6, duration: 0.35 }, 0.35)
      .to(cameraRig.position, { x: -1.35, y: 1.55, z: -11.8, duration: 0.35 }, 0.55)
      .to(cameraRig.quaternion, { x: phoneQuaternion.x, y: phoneQuaternion.y, z: phoneQuaternion.z, w: phoneQuaternion.w, duration: 0.2 }, 0.55)
      .to(cameraRig.position, { x: -1.85, y: 1.42, z: -12.55, duration: 0.2 }, 0.75)
      .to(screen.scale, { x: 8, y: 8, z: 8, duration: 0.2 }, 0.75)
      .to(host.querySelector(".shh-cinematic-vignette"), { opacity: 0, duration: 0.05 }, 0.95);

    // Ambient animation is independent of scroll progress and stays subtle.
    ambientLight = gsap.to(roomLight, {
      intensity: initial.lightIntensity * 1.035,
      duration: 3.8,
      yoyo: true,
      repeat: -1,
      ease: "sine.inOut"
    });
    const render = (now = performance.now()) => {
      if (disposed || document.hidden || now - lastRenderAt < frameInterval) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      lastRenderAt = now;
      host.dataset.ambientFrames = String((Number(host.dataset.ambientFrames) || 0) + 1);
      mixers.forEach((mixer) => mixer.update(delta));
      renderer.render(scene, camera);
    };
    renderer.setAnimationLoop(render);

    cleanupCurrent = () => {
      ambientLight.kill();
      dispose();
      host.remove();
    };
  } catch (error) {
    console.warn("[StudentHubHelp cinematic intro] fail-open:", error);
    failOpen();
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", start, { once: true });
} else {
  start();
}

window.addEventListener("pagehide", () => cleanupCurrent?.(), { once: true });
