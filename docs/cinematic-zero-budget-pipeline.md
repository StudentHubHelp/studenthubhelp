# StudentHubHelp cinematic opening — zero-budget pipeline

## Budget rule
Target spend: INR 0. No paid artists, subscriptions, credits, marketplace purchases or paid rendering services. Use GitHub Actions runners and free/open-source tools only. GitHub Actions minutes/storage are subject to the account's current plan quotas; do not enable paid overages.

## Toolchain
- Blender headless: procedural environment, lighting, rig adjustments and GLB export.
- Ara 3D Gen: candidate free/open-source rigged human generator (MIT code; exported character assets must be checked against their own asset licence).
- MakeHuman / MPFB: fallback for a rigged human base; bundled MakeHuman assets are CC0, but check every optional clothing/hair asset's licence.
- Three.js + GSAP ScrollTrigger: website-side scroll controller already scaffolded.

## Production order
1. Build a low-poly but compositionally accurate gate/corridor/room blockout in Blender Python.
2. Generate a human base with a free character tool. Select age-appropriate student styling and ordinary clothing; do not infer or exaggerate identity from appearance.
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
The GitHub export scaffold and requirements are committed in PR #213. The free toolchain is documented; actual character generation, Blender export, visual review, device QA and deployment are still pending. No paid services have been engaged.
