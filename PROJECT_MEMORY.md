# Survival Frontier — Project Memory

> Living handoff notes for future work. Update this file after meaningful decisions, verified fixes, builds, and workflow changes. Treat the repository and current CI/PR state as the source of truth; do not assume an old note is still current.

> **Snapshot update rule:** Whenever recording a new “latest” handoff, replace the existing `Latest session snapshot` section in place with the newest complete state. Do **not** append another dated snapshot or stack new status notes on top of old ones. Rewrite the section so its date/time, PR, branch, commit, workflow, CI result, and APK status all describe the current verified state; remove or correct stale details. Keep enduring project rules and architecture decisions in their own sections, updating those in place too when they change.

## Latest session snapshot — 2026-12-13, 20:02 (America/Sao_Paulo, UTC−03:00)

This timestamp marks when this handoff snapshot was checked and written. For every future update, replace this section with the actual local date and time of that session.

### Last PR / branch / build / APK context

- Repository: `mateusjauleite-lgtm/Survival-frontier-`; default branch: `main`.
- Last relevant PR: [PR #6 — WIP: establish Three.js r171 WebGL geospatial baseline](https://github.com/mateusjauleite-lgtm/Survival-frontier-/pull/6).
- PR status at snapshot: **OPEN, DRAFT**. Do not treat it as merged.
- Head/source branch: `feat/spherical-geospatial-rendering`.
- Base/target branch: `feat/earth-dem-proximity`.
- Latest branch commit verified: `4aad98908259ac8d086f3312b63f7e80fc4ab4d8` — `Test spherical tile edge skirt geometry`.
- Latest CI run: [GitHub Actions #49174125045](https://github.com/mateusjauleite-lgtm/Survival-frontier-/actions/runs/49174125045) (workflow run 78).
- CI result: **SUCCESS**. The test job passed headless regression/canon checks and the local game-server smoke test.
- APK status for this PR/run: **NO APK GENERATED / NO ARTIFACT**. The Actions artifacts endpoint returned `total_count: 0`; this run was repository checks/CI, not an Android APK build.
- Therefore the accurate checkpoint is: spherical geospatial CI passed; PR #6 remains draft/open; Android device validation and APK generation are still outstanding/not confirmed.
- Do not infer that a successful CI build means an APK exists. Record APK workflow URL, artifact name, and download availability only after verifying them.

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

## Current verified checkpoint — 2026-12-13

### Spherical geospatial branch

- Branch: `feat/spherical-geospatial-rendering`.
- Latest verified commit: `4aad98908259ac8d086f3312b63f7e80fc4ab4d8` — “Test spherical tile edge skirt geometry”.
- GitHub Actions run: [#49174125045](https://github.com/mateusjauleite-lgtm/Survival-frontier-/actions/runs/49174125045), workflow run number 78.
- Result: **success**. The `test` job completed successfully, including headless regression/canon checks and local game-server smoke test.
- Pull request: [#6 — WIP: establish Three.js r171 WebGL geospatial baseline](https://github.com/mateusjauleite-lgtm/Survival-frontier-/pull/6).
- PR state at this checkpoint: open and draft. Head branch is `feat/spherical-geospatial-rendering`; base branch is `feat/earth-dem-proximity`.
- Important distinction: the verified run is the repository checks/CI workflow. It is not evidence of an Android APK artifact.

### What PR #6 establishes

- Three.js r171 with WebGL as the rendering baseline.
- Web-Mercator XYZ projection mapped into the project's geocentric Earth orientation.
- Spherical `BufferGeometry` patch builder, validating missing elevation samples.
- Patch elevation uses `terrainRadiusAt()`, the same radial surface query used by altitude/contact collision.
- Headless regression coverage for projection, sphere radius, outward triangle winding, and body-to-patch integration.
- The latest successful CI confirms the repository checks and smoke test pass at commit `4aad989`.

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

Last updated: 2026-12-13.
