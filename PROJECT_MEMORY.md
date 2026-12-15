# Survival Frontier — Project Memory

> Living handoff notes for future work. Update this file after meaningful decisions, verified fixes, builds, and workflow changes. Treat the repository and current CI/PR state as the source of truth; do not assume an old note is still current.

> **Snapshot update rule:** Whenever recording a new “latest” handoff, replace the existing `Latest session snapshot` section in place with the newest complete state. Do **not** append another dated snapshot or stack new status notes on top of old ones. Rewrite the section so its date/time, PR, branch, commit, workflow, CI result, and APK status all describe the current verified state; remove or correct stale details. Keep enduring project rules and architecture decisions in their own sections, updating those in place too when they change.

## Latest session snapshot — 2026-12-14, 21:58 (America/Sao_Paulo, UTC−03:00)

This snapshot was checked and written at the timestamp above. It records the latest verified GitHub state plus the user's latest gameplay report. Keep user-reported runtime observations distinct from CI evidence.

### Current PR / branch / commit / build / APK

- Repository: `mateusjauleite-lgtm/Survival-frontier-`; default branch: `main`.
- Latest relevant PR: [PR #6 — WIP: establish Three.js r171 WebGL geospatial baseline](https://github.com/mateusjauleite-lgtm/Survival-frontier-/pull/6).
- PR status: **OPEN, DRAFT; not merged**.
- Head/source branch: `feat/spherical-geospatial-rendering`.
- Base/target branch: `feat/earth-dem-proximity`.
- Current PR head commit: `d22ac96f8493b5e4fb26f12dd951530f6175d5f6` — `test: assert satellite imagery runtime isolation`.
- Latest repository checks: [Actions run #96](https://github.com/mateusjauleite-lgtm/Survival-frontier-/actions/runs/49425221697) — **SUCCESS**, on the current PR head.
- Latest Android build: [Actions run #131](https://github.com/mateusjauleite-lgtm/Survival-frontier-/actions/runs/49425221610) — **SUCCESS**.
- Build #131 was triggered by pull_request on `feat/spherical-geospatial-rendering`, commit `d22ac96`. Started 2026-12-14 21:02:16 and completed 21:04:36 (America/Sao_Paulo).
- APK artifact: `star-frontier-android-apk`, 8,846,540 bytes (about 8.85 MB), available and not expired when checked. Artifact expires 2026-12-17 21:04 (America/Sao_Paulo). [Artifact/run details](https://github.com/mateusjauleite-lgtm/Survival-frontier-/actions/runs/49425221610).
- This APK is built from the PR branch/head commit, **not from a merge into main**. Do not describe it as a main-branch release.
- The immediately preceding attempt on commit `521e390` had failed repository checks and a cancelled APK workflow; the newer commit `d22ac96` has successful checks and APK build. Do not let the older failed attempt override the latest successful state.

### Gameplay status — user-reported device test

- The user reports that **gameplay has returned and is running again**.
- Current remaining visible problem: **Earth is without its terrain mesh**.
- Earth mesh correction/update is pending. Treat this as an open runtime issue, not as fixed by the successful CI or APK build.
- The next task is to investigate why the Earth mesh is not appearing in gameplay, using the current PR/build as the baseline. Do not change unrelated gameplay systems or broaden the architecture before identifying the cause.
- Runtime observation above comes from the user's test report; it has not been independently reproduced by CI.

---

## Project identity and working rules



- Repository: `mateusjauleite-lgtm/Survival-frontier-`.
- Default branch: `main`. This is the project’s main repository.
- This repository is a separate game/lab project from `Star.frontier` and `Star.frontierBeta`. Do not mix their branches, PRs, or implementation status.
- Work incrementally: investigate the specific reported issue, identify its cause, then make the smallest focused correction. Do not broaden the architecture or change debugging direction without evidence and authorization.
- Before modifying code, inspect the current branch, PR, recent commits, and workflow status. Preserve existing work and avoid overwriting unrelated changes.
- Do not assume every game, video, library, or visual reference is intended for integration. First establish whether it is for discussion, evaluation, or implementation.
- The user primarily works from an Android phone and GitHub/browser workflows; prefer changes that can be reviewed and built through GitHub Actions.
- Distinguish CI/test success from an Android APK build. Never report an APK as generated unless an APK workflow/artifact confirms it.

## Current verified checkpoint — 2026-12-14

### Latest spherical geospatial PR state

- PR: [#6 — WIP: establish Three.js r171 WebGL geospatial baseline](https://github.com/mateusjauleite-lgtm/Survival-frontier-/pull/6).
- State: **open, draft, not merged**.
- Head: `feat/spherical-geospatial-rendering`; base: `feat/earth-dem-proximity`.
- Current head: `d22ac96f8493b5e4fb26f12dd951530f6175d5f6` — “test: assert satellite imagery runtime isolation”.
- Latest checks run #96: success.
- Latest Android APK run #131: success; artifact `star-frontier-android-apk` exists (8,846,540 bytes). It was built from the PR branch, not main.
- Previous PR description still says tests were not executed and no APK was generated. That text is now stale relative to Actions runs #96 and #131; the PR remains draft and must not be treated as ready/merged solely because CI and APK succeeded.

### Gameplay and Earth mesh status

- User-tested gameplay has returned and is running again.
- The Earth currently appears **without its terrain mesh**.
- Mesh correction/update remains pending. Successful CI/APK workflows do not prove that the Earth mesh renders correctly at runtime.
- Next focused investigation: trace the Earth mesh creation/attachment/visibility path in the current branch and identify why the mesh is absent. Preserve the working gameplay state and avoid unrelated changes.
- This runtime status is a user report, not an automated test result.

### What PR #6 establishes

- Three.js r171 with WebGL as the rendering baseline.
- Web-Mercator XYZ projection mapped into the project's geocentric Earth orientation.
- Spherical `BufferGeometry` patch builder, validating missing elevation samples.
- Patch elevation uses `terrainRadiusAt()`, the same radial surface query used by altitude/contact collision.
- Headless regression coverage for projection, sphere radius, outward triangle winding, and body-to-patch integration.
- Current head commit has passing repository checks and a successful Android APK workflow.

### Geospatial architecture constraints

- The global ETOPO grid remains the authoritative elevation source.
- Spherical patches refine/interpolate the existing elevation source; they do not silently create a second DEM or claim higher source resolution.
- The patch builder receives the authoritative elevation sampler.
- Do **not** attach the standard three-tile `TileMap` or its PlaneGeometry-derived `TileGeometry` directly to the spherical Earth. Evaluate/reuse suitable tile-management and LOD ideas without introducing a competing flat mesh or duplicate terrain/collision surface.
- Keep terrain rendering, radial surface queries, altitude, and contact/collision consistent.
- Preserve outward triangle winding and continuity across spherical tile edges.

## Next geospatial work (not yet verified complete)

1. Review the latest PR #6 diff and successful CI result; reconcile the PR description, which may still contain an older statement that tests had not run.
2. Implement camera/horizon-aware quadtree selection and LOD scheduling.
3. Add asynchronous tile cache, cancellation, memory budget, and tile lifecycle management.
4. Validate edge stitching/skirts and cross-tile normal continuity.
5. Define safe live-scene patch replacement.
6. Validate performance and rendering on Android WebGL.
7. Evaluate Takram Atmosphere integration against the existing lighting/atmosphere system.
8. Evaluate a properly licensed and attributed NASA Black Marble VIIRS source for night-side Earth visuals.

Do not mark these tasks complete based on planning or code presence alone; require test, runtime, or device evidence.

## External technology references

- **three-tile**: investigate its tile management/LOD scheduling concepts; do not add a second competing terrain mesh to the spherical Earth.
- **Takram Atmosphere**: evaluate integration with the existing atmosphere and lighting pipeline before adopting it.
- **NASA Black Marble**: evaluate as a night-side visual layer; verify source, licensing, attribution, resolution, and mobile performance before integration.

## Session handoff format

When continuing work, record:
- Date and repository/branch.
- PR number and base/head branches.
- Commit SHA.
- Exact workflow run URL and conclusion.
- Whether the result is CI-only, runtime-tested, device-tested, or an APK build.
- What changed and what remains.
- Any user decision or explicit constraint that must not be changed without permission.

Last updated: 2026-12-14.
