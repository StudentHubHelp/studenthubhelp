# StudentHubHelp cinematic opening — zero-budget pipeline

## Budget rule
Target spend: INR 0. No paid artists, subscriptions, credits, marketplace purchases or paid rendering services. Use GitHub Actions runners and free/open-source tools only. GitHub Actions minutes/storage are subject to the account's current plan quotas; do not enable paid overages.

## Toolchain
- Blender headless: procedural environment, lighting, rig adjustments and GLB export.
- MPFB 2.0.18 (pinned): free/open-source Blender human generator with parametric character creation and automatic rigs; installed in the Blender 4.2.3 GitHub Actions runtime. Use the official MakeHuman system asset pack (CC0) for base skin, eyes, eyebrows, eyelashes, hair, teeth and system clothing, plus the official Skins 02, Shirts 01, Pants 01 and Poses 01 packs (CC0); the bronze male skin variant and a natural seated pose are used for the student. The student must still be styled, posed seated, fitted with a phone grip and animated before acceptance.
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
The original architectural blockout builds successfully in GitHub Actions and its preview has been inspected; it is a compositionally readable but stylized blockout, not final photorealism. MPFB 2.0.18 installed successfully and the official CC0 system, shirt and pants packs downloaded and passed ZIP integrity checks. The first character build exposed a Python material-helper ordering bug; that is fixed. A rebuild is now using two-bone IK to place both hands around the phone, a CC0 bronze male skin, and lower-intensity room lighting. The new rigged student preview, animation clips and modular GLB exports remain unverified until the workflow artifact is reviewed. No paid services have been engaged.
