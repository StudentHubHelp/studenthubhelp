# StudentHubHelp Cinematic Opening Experience

Status: implementation foundation in draft PR #213; not enabled on production.
Branch: feat/cinematic-scroll-intro

## Approved experience

- Visual style: realistic cinematic 3D.
- Character: one Indian college student seated on a hostel bed, using a phone.
- Intro frequency: every fresh Homepage load.
- Main motion: controlled only by visitor scroll progress; scrolling upward reverses the scene.
- Ambient motion: continues independently while the scroll position is stationary (subtle breathing, tiny wrist/finger movement, gentle light variation).
- Skip: always available and immediately reveals the existing Homepage.
- Accessibility: reduced-motion preference bypasses the 3D intro and reveals the Homepage immediately.
- Mobile: touch-scroll driven, with a simplified camera framing and lower-cost assets.
- Existing Homepage, navbar, search, categories, Supabase behavior, SEO metadata/schema, and routing must remain intact.

## Scene timeline

The percentages are normalized ScrollTrigger progress, not elapsed time.

| Progress | Scene | Scroll-controlled motion | Ambient motion |
|---|---|---|---|
| 0–15% | Branded hostel gate | camera approaches; gate opens | subtle light flicker |
| 15–35% | Room entry | camera passes through doorway into room | curtain/light movement |
| 35–55% | Student | camera approaches student | breathing, small posture motion |
| 55–75% | Phone | camera frames phone and screen | hand/finger movement |
| 75–95% | Screen expansion | phone screen expands to viewport | ambient motion fades |
| 95–100% | Homepage reveal | 3D layer fades away; real DOM is revealed | stop scene animation |

At any point, scroll-up must reverse the main camera/scene timeline. Ambient animation is independent and must not alter scroll progress.

## Technical architecture

1. Existing `index.html` remains the canonical Homepage and source of truth.
2. A dedicated, isolated intro host is layered above the Homepage. It must not replace or duplicate the Homepage.
3. Three.js renders the 3D scene and GLB assets.
4. GSAP ScrollTrigger maps the pinned intro section's scroll progress to a deterministic master timeline.
5. Ambient animation uses a separate, low-amplitude animation loop and pauses when the page is hidden or the device requests reduced motion.
6. The phone's visual screen is a curated, perspective-matched preview of the actual Homepage. At the final transition, that preview is crossfaded/masked into the existing live DOM. A live cross-origin iframe or a screenshot-only final Homepage is not acceptable.
7. The existing Homepage continues its normal data loading behind the intro. After reveal, native page scrolling resumes.
8. If WebGL, model loading, or animation initialization fails, remove the intro host and show the existing Homepage without blocking interaction.

## 3D scene node and coordinate contract

- Use glTF standard Y-up coordinates, meters, and a consistent world origin across all scene files.
- The camera rig starts at (0, 1.55, 7.5) and travels through the room along the negative Z axis; models must be authored to this path.
- `Gate_Left` and `Gate_Right` are separate meshes with hinge pivots at the door jambs.
- `Student_Rig` is the root node for the seated student; the phone is held in the student's hands and is aligned to the camera path.
- `Phone_Screen` is a UV-mapped mesh plane with its front normal facing the camera path.
- `Room_Key_Light` is a real glTF light node with an intensity property.
- Student animation clips must be named `Breathing`, `PhoneScroll`, and `HandIdle`; room ambient clip may be named `CurtainIdle`.
- Scene assembly must be previewed with the production camera positions before exporting the final GLBs.

## Asset requirements

Required production assets:
- `assets/cinematic/hostel-entry.glb`: doorway, gate, hallway and room shell.
- `assets/cinematic/hostel-room.glb`: bed, desk, chair, books, bag, window and room dressing.
- `assets/cinematic/student.glb`: rigged Indian college student with facial details, clothing and animation-ready skeleton.
- `assets/cinematic/phone.glb`: smartphone body, glass and screen plane with UVs.
- `assets/cinematic/room-lighting.ktx2` or equivalent optimized environment texture.
- `assets/cinematic/homepage-screen.webp`: temporary perspective-matched screen preview generated from the current Homepage. Must be refreshed if the screen composition changes.

All models must be original, licensed for commercial use, or accompanied by documented redistribution rights. No unverified third-party model URLs.

### Custom production approach (approved)

The user selected a fully custom scene. Do not assemble the final scene from downloaded stock models or substitute a generated still image for a 3D asset.

### Custom build package

Create one coherent art-directed scene package with these deliverables:

1. **Environment:** original hostel gate and corridor, then a connected Indian student hostel room. Keep architecture, materials, scale and lighting consistent across the camera path.
2. **Student:** original realistic Indian college-student character, seated naturally on a hostel bed, with student-appropriate everyday clothing. The character must be rigged and include subtle breathing plus hand/wrist/finger phone-use motion.
3. **Phone:** original smartphone model with a clean UV screen plane. Screen perspective must match the camera approach and carry the current Homepage preview.
4. **Animation:** named clips from the node contract above, with the camera controlled separately by scroll progress.
5. **Export:** optimized GLB/KTX2 outputs, source Blender project files, texture sources, license/asset provenance note, and preview renders for mobile and desktop.

### Production workflow

- Build in Blender using original geometry/materials and a custom rig; use procedural geometry only for environment blockout, never as a substitute for the final realistic student.
- Work from a single scale/origin/camera specification so the gate, room, student and phone align without runtime guesswork.
- Produce low-poly/retopologized game-ready meshes, bake details into optimized textures, then export GLB with Meshopt/Draco and KTX2 where supported.
- Render review frames at the six timeline milestones and at the required viewport sizes before accepting the package.
- Keep Blender source project files and export scripts in a separate production-artifact location or release artifact; do not commit large unoptimized source textures to the website repository.
- Add the final GLBs only after visual review, animation validation, payload measurement and rights confirmation.

### Current production limitation

A free Blender 4.2.3 headless runtime is now running in GitHub Actions. The original procedural hostel architecture blockout has been generated as a native `.blend` scene with a preview PNG and uploaded as the `studenthubhelp-original-hostel-environment-blockout` workflow artifact. A subsequent Blender build added named gate hinge pivots and included gate bars/rails in the entry export collection; that rebuild and artifact upload passed in GitHub Actions. The preview has been visually inspected: the gate/corridor/room composition is readable, but the result remains a stylized architectural blockout rather than a final photorealistic environment. A pinned MPFB 2.0.18 pipeline plus CC0 skin, hair, shirt, trouser and shoe packs has been added to GitHub Actions. The first character/phone build is running; its seated pose, rig, animation clips and GLB exports are not accepted until the output artifact is inspected. Do not enable the intro or mark Phase 3 complete until those assets exist and pass review.

## Asset quality and optimization gates

- GLB with mesh compression (Draco or Meshopt) and KTX2 textures where supported.
- Target initial 3D payload: <= 3 MB on mobile; total optional assets <= 8 MB.
- Mobile texture target: 1K; desktop texture target: up to 2K.
- Avoid unnecessary bones, draw calls, 4K textures, and transparent overdraw.
- Student rig must support subtle breathing and wrist/finger animation without changing the scroll-controlled camera.
- Separate camera animation from ambient character/light animation.
- Models must be framed and tested at 360x800, 390x844, 768x1024, 1366x768 and 1440x900.

## Scroll and interaction rules

- The pinned intro has a bounded scroll distance. It must not capture or disable the browser wheel.
- Mouse wheel, trackpad, touch, keyboard and browser scroll restoration must behave naturally.
- Scroll down advances; scroll up reverses; stopping scroll freezes the master timeline at the exact current progress.
- Ambient motion continues at a low frame rate while the tab is visible.
- Skip control is keyboard accessible and has a visible focus state.
- On skip, remove pinning and reveal the existing Homepage at its top; do not leave a blank spacer.
- Intro must not replay from internal navigation, hash navigation, or browser back/forward restoration within the same document. A fresh top-level Homepage load plays it again, matching the approved "every" setting.

## Performance and reliability

- Load the intro code only on the Homepage.
- Preload only the small gate/first-scene asset; load later assets progressively.
- Do not delay fonts, hero image, search, or existing Homepage data requests.
- Use `requestAnimationFrame` only while visible; cap mobile rendering to a sensible frame rate.
- Pause rendering on `visibilitychange`, `pagehide`, and when the intro is completed/skipped.
- Provide a static poster fallback and immediate Homepage reveal on WebGL failure.
- Respect `prefers-reduced-motion: reduce`.
- Avoid layout shifts: intro host is fixed/overlayed and does not mutate the underlying Homepage layout.
- Never change SEO titles, descriptions, canonical tags, robots directives, sitemap generation, JSON-LD, or indexing behavior.

## Implementation phases and current status

1. Existing website audit — completed separately.
2. 3D scene blueprint — completed in this document.
3. Production 3D asset creation and licensing — in progress; original hostel blockout and hinge-pivot rebuild pass in GitHub Actions. MPFB 2.0.18 and CC0 system/shirt/pants packs install and pass integrity checks. The first rigged student/phone prototype and three named clips exported successfully. Visual review found the arms were not naturally holding the phone, skin tone was too pale under the initial lighting, and the student GLB was 22.7 MB. The two-hand IK experiment was visually rejected because it distorted the arms. A compatible CC0 natural sitting pose from Poses 01 now replaces IK; the phone is positioned from the posed hand locations, with a warmer bronze skin tint and softer lighting. The rebuilt preview, compression and visual acceptance remain pending.
4. Scroll timeline/controller — isolated controller updated for glTF Y-up coordinates, exact `scrub: true` locking, reversible camera path, independent frame-capped ambient motion and Meshopt decoder support. Static contract tests pass; model/browser validation remains pending.
5. Live Homepage screen/reveal integration — a real public Homepage capture script is prepared at a phone-matched 420×756 viewport. It has not yet been run; `index.html` remains intentionally untouched until the real screenshot and visual QA are approved.
6. Responsive/performance optimization — scoped CSS, frame cap and hierarchy-safe Meshopt/WebP optimizer script added. Actual GLB compression, payload measurement and device profiling remain pending.
7. Browser/device QA — isolated Playwright harness now tests scroll freeze/reverse, independent ambient frames, skip, reduced motion and mobile skip. It is not yet run against the generated GLBs.
8. GitHub CI/review/deployment — draft PR #213; recent source/manifest quality gates pass. Environment and student asset workflows are in progress. Production merge/deployment remains gated on all asset, browser, performance and Homepage checks.

## Release gates

Do not merge or deploy the intro as active until:
- all required GLB assets are present and licensed;
- the real phone-screen preview has been generated and checked against the Homepage;
- scroll forward/reverse, skip, reduced motion, touch and keyboard tests pass;
- production Homepage works unchanged after reveal;
- mobile performance and WebGL fallback tests pass.

The absence of the GLB assets is a hard gate, not a reason to ship placeholder geometry or a fake "realistic" scene.
