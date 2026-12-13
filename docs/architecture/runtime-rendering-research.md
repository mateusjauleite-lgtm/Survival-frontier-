# Runtime rendering research and integration plan

This laboratory keeps the existing Three.js WebGL renderer and the current radial planet surface as the single source of visual terrain and collision.

## Integrated in this phase

- Runtime frame telemetry: FPS estimate, CPU frame duration (update + render), draw calls, triangle count and effective pixel ratio. Read the live snapshot through `game.engine.performance.snapshot()` in the browser runtime.
- Conservative adaptive resolution: samples 30 frames at a time, lowers pixel ratio after sustained frame times above 19 ms, and restores it slowly after sustained headroom below 14.5 ms. It is bounded by the device's initial pixel ratio and a 0.75 minimum. It does not alter simulation timestep, world coordinates, terrain data or collision.
- Headless regression coverage for telemetry and resolution changes.

GPU frame time is not currently measured. Three.js draw statistics are not a substitute for GPU timing; a WebGL timer-query extension can be evaluated separately where supported.

## Deliberately not imported yet

### Geographic tile LOD (`three-tile` concept)

The current planet is a radial sphere grid. `terrainRadiusAt()` queries the same triangle data used by the rendered geometry. A separate geographic tile renderer would create a competing surface and could desynchronize collision. First prototype LOD by varying detail within the existing terrain contract, with shared edge stitching and identical collision sampling. Do not add a second planet mesh or a WebGPU renderer.

### Atmosphere (`@takram/three-atmosphere` concept)

The referenced implementation targets WebGPU/TSL, while this project currently constructs `THREE.WebGLRenderer`. Do not vendor the WebGPU package or change renderers for this experiment. The compatible path is a WebGL shader/material integrated with the existing `initLighting()` / `updateLighting()` lifecycle and altitude blend. Validate mobile shader cost before enabling it by default.

### NASA Black Marble

Keep Blue Marble as the daytime surface and NOAA ETOPO as physical elevation. Black Marble should be an optional night-light overlay blended by the local sun direction, never used for terrain height. Before adding assets, pin the exact public NASA product, usage terms, resolution, storage footprint and a mobile-friendly mip/compression strategy. Avoid embedding a full-resolution global texture without measuring memory cost.

## Next validation sequence

1. Run repository regression tests and Android build on this branch.
2. Record a baseline and compare FPS/frame time/draw calls on the target Android device.
3. Prototype shared-grid LOD in isolation and verify visual/collision agreement at tile boundaries.
4. Prototype WebGL atmosphere and measure shader cost.
5. Add a licensed, size-budgeted Black Marble overlay and validate day/night blending.

All experiments remain on `feat/earth-dem-proximity`; no merge or new branch is part of this work.