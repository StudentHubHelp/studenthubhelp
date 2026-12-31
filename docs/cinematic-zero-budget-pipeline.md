# StudentHubHelp cinematic opening — zero-budget pipeline

## Budget rule
Target spend: INR 0. No paid artists, subscriptions, credits, marketplace purchases or paid rendering services. Use GitHub Actions runners and free/open-source tools only. GitHub Actions minutes/storage are subject to the account's current plan quotas; do not enable paid overages.

## Toolchain
- Blender headless: procedural environment, lighting, rig adjustments and GLB export.
- MPFB 2.0.18 (primary character-generation candidate): free/open-source Blender human generator; supports parametric character creation and automatic standard/Rigify rigs. Requires Blender 4.2 or newer. Use its CC0 MakeHuman system asset pack as the initial source for skin/eyes/teeth; optional clothing, hair and pose packs must be individually licence-checked. The character still needs custom styling, seated posing, phone grip and animation before acceptance.
- Ara 3D Gen: secondary candidate only; code is MIT, but generated/exported asset rights must be checked separately before use.
- Three.js + GSAP ScrollTrigger: website-side scroll controller already scaffolded.

## Production order
1. Build a low-poly but compositionally accurate gate/corridor/room blockout in Blender Python.
2. Install MPFB 2.0.18 in the Blender 4.2.3 GitHub Actions runtime and fetch the minimum CC0 system assets. Generate a human base with an original student-specific appearance; then apply reviewed clothing/hair assets with recorded licences.
3. Create a seated pose, phone grip and separate phone screen plane; rig/weight and test deformations.
4. Create independent idle clips (breathing, phone scroll, hand/finger idle) and ensure the main camera path is controlled only by scroll.
5. Export modular GLBs and run the manifest/size/name checks.
6. Capture preview renders and review on mobile and desktop.
7. Only after visual approval and browser QA, wire the controller into index.html.

## Non-negotiable quality gate
A generated standing avatar, static mannequin, generic room or fake homepage screenshot is not the final experience. The student must be seated and naturally use the phone; the phone screen must show the approved real Homepage capture, then reveal the actual existing Homepage DOM. If free tooling cannot meet this bar, retain the prototype and keep production activation disabled.

## Rights and privacy
Record the exact tool version, source URL, asset licence and any attribution for every imported/generated asset. Never upload credentials, user records, Supabase secrets or private site data to character-generation services. Use only a public Homepage capture on the phone.

## Current status
The original architectural blockout now builds successfully in GitHub Actions and is available as a workflow artifact. MPFB 2.0.18 is selected as the next free character-generation candidate based on its documented Blender 4.2+ support and automatic rigging. The MPFB installation/asset download and unattended character-generation script have not yet been validated in CI; seated posing, phone grip, animations, GLB export, visual review, device QA and deployment remain pending. No paid services have been engaged.
