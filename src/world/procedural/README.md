# Procedural spherical world generator

This folder vendors the generation engine from [davudk/procedural-world-generation](https://github.com/davudk/procedural-world-generation), pinned to commit `f7b1daa7a61af3ce9bf7e06fa77dfc4fcf89296c` under its MIT license (see `vendor/LICENSE`).

The TypeScript generation and shared modules are kept under `vendor/src`. The standalone WebGL2 renderer, demo UI, export UI and app shell are intentionally not copied: Survival Frontier already owns its Three.js renderer, game loop, body mesh and collision surface.

`generateProceduralSphere()` runs the upstream spherical pipeline in a dedicated worker and returns a cube-sphere elevation field in metres. `sampleProceduralSphereElevation()` samples that field by body-local direction.

Important boundaries:
- This API is opt-in and does not replace or modify NOAA ETOPO 2022.
- It does not automatically alter any live planet mesh, collision query, save data or body definition.
- Generation currently uses the upstream preview pipeline and its supported spherical stages; it is not the source project's full flat-world renderer or a high-resolution planetary tile system.
- The returned field is suitable for a later, explicitly wired procedural body or visual experiment. A game integration must update rendering and collision from the same field to preserve the physical-world contract.

Visual reference: upstream `docs/images/earth.png`.
