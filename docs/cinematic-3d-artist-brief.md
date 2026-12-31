# StudentHubHelp — Zero-Budget Custom 3D Production Brief

## Project
Create an original, realistic, cinematic 3D opening for https://studenthubhelp.in/. This is a zero-budget custom production. Do not hire an artist or purchase assets. Use Blender headless in GitHub Actions, procedural modelling, and verified free/open-source character tools. Do not present stock assets as the final custom scene. The final experience is controlled by visitor scrolling and reveals the existing live Homepage DOM at the end.

## Creative direction
- Realistic, premium, warm, believable Indian student-hostel atmosphere.
- One Indian college student, seated naturally on a hostel bed, casually using a smartphone.
- Original branded hostel gate, connected corridor and hostel room.
- No visible personal data or fake website UI on the phone. The phone screen will show an approved capture of the actual StudentHubHelp Homepage.
- The student should feel natural and age-appropriate, with everyday student clothing. Avoid caricature or stereotyped styling.

## Required scene beats
1. Branded hostel gate approaches and opens.
2. Camera passes through corridor/doorway into a connected hostel room.
3. Camera approaches the seated student.
4. Camera frames the phone in the student's hands.
5. Phone screen expands to fill the viewport.
6. 3D layer transitions away to reveal the actual existing Homepage.

## Zero-budget production method
- Blender is free/open-source and will run headlessly on a GitHub Actions runner; the site owner does not need to install it.
- Build the original gate, corridor, room, furniture, lighting and phone procedurally in Blender Python.
- Evaluate free/open-source character creation first: Ara 3D Gen (MIT code; verify each exported asset's licence), MakeHuman/MPFB (CC0 character assets; open-source tools), or an equivalent verified pipeline.
- The final student must be seated, dressed appropriately, rigged, and convincingly holding/using the phone. A standing preset or static mannequin does not satisfy acceptance.
- If a free character generator cannot deliver the required pose and animation, build a clearly labelled prototype/blockout and keep the live intro disabled rather than claiming photorealism.

## Required deliverables
- Original Blender source project (.blend), packed or accompanied by all source textures.
- Original gate/corridor/room geometry, materials, lighting and props.
- Realistic rigged student with a clean deformation-ready skeleton.
- Phone model with a separate UV-mapped screen plane named Phone_Screen.
- Animation clips named exactly: Breathing, PhoneScroll, HandIdle. Optional room clip: CurtainIdle.
- GLB exports at:
  - assets/cinematic/hostel-entry.glb
  - assets/cinematic/hostel-room.glb
  - assets/cinematic/student.glb
  - assets/cinematic/phone.glb
- Preview renders at all six timeline milestones and mobile/desktop aspect ratios.
- Asset provenance and rights statement confirming all created assets are original and commercially usable by StudentHubHelp, with source files transferable to the project.
- A short turntable/animation preview video for review.

## Technical contract
- glTF Y-up, meters, consistent origin and camera path.
- Camera initial position target: (0, 1.55, 7.5), travelling generally along negative Z.
- Required node names: Gate_Left, Gate_Right, Student_Rig, Phone_Screen, Room_Key_Light.
- Gate_Left and Gate_Right need separate hinge pivots.
- Phone_Screen must be UV mapped and front-facing to the camera approach.
- Exported clips must retain the exact names above.
- Keep scene modular so the website can progressively load scene assets.
- Optimize meshes and textures; target initial mobile 3D payload <= 3 MB and all optional 3D assets <= 8 MB. Mobile textures target 1K; desktop up to 2K. Report actual sizes and any trade-offs.

## Scroll and motion requirements
- Main camera and scene transitions are deterministic and driven by scroll progress; scroll-up reverses them.
- Stopping scroll freezes the main scene at its exact progress.
- Ambient breathing and small hand/finger movement continue independently while the page is visible.
- No camera drift or scene progression from elapsed time.
- Must be reviewable at 360x800, 390x844, 768x1024, 1366x768 and 1440x900.

## Acceptance / payment milestones
1. Blockout approval: gate-to-room layout, camera path and composition.
2. Character approval: student look, seated pose, rig and phone grip.
3. Animation approval: breathing and phone-use clips.
4. Final delivery: optimized GLBs, Blender source, preview renders, rights statement and successful automated export validation.

Do not purchase assets, subscriptions, credits or artist services. Do not transfer website credentials or production secrets to third-party tools. Keep all source projects and export artifacts in the project repository/GitHub Actions.
