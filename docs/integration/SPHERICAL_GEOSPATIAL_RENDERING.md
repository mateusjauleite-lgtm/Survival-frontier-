# Spherical geospatial rendering integration

Branch: `feat/spherical-geospatial-rendering`
Base: `feat/earth-dem-proximity`
Renderer target: Three.js r171 / WebGL2 (no WebGPU migration).

## Dependency baseline

- `three@0.171.0`: one npm-managed runtime instance; removes the r160 import-map/alias override.
- `three-tile@0.11.8`: peer dependency targets Three.js 0.171.0.
- `@takram/three-atmosphere@0.19.1`: WebGL/GLSL implementation; do not import its `/webgpu` entry point.
- `postprocessing@6.39.6`: post-processing peer for the Takram WebGL aerial-perspective effect.

## Non-negotiable world contract

The existing Survival Earth remains an origin-centred spherical/radial world. The existing terrain radius grid remains the authority for visible ground, altitude and collision until a replacement is proven to share one geometry/contact source.

Do not attach a default `three-tile` `TileMap` directly to the Earth. Its current map implementation is a projected map surface (Web Mercator / local map frame), not a geocentric globe. Doing so would create the second, flat terrain surface that this integration is intended to avoid.

The three-tile work therefore requires a globe adapter: tile selection and source loading may be reused, but tile bounds, vertex positions, normals, morphing, skirts and ray/contact queries must be mapped onto the same spherical reference frame and radial terrain contract. Until that adapter exists and passes tests, the dependency is present but no TileMap is instantiated in the gameplay scene.

## Integration sequence

1. Upgrade the runtime dependency from the vendored Three.js r160 to npm Three.js r171. Keep WebGLRenderer and the Capacitor WebView path.
2. Build the spherical tile adapter around the existing Earth radial frame. Preserve floating-origin handling and ensure tile geometry is the same geometry used by collision/altitude queries. No parallel planar map.
3. Integrate Takram's WebGL API only (`AerialPerspectiveEffect`, `PrecomputedTexturesGenerator`, `SkyMaterial` / `SunDirectionalLight` as appropriate). Do not use the OpenSkyFlight TSL or `three/webgpu` implementation. Gate expensive post-processing by device capability and proximity.
4. Add Black Marble as a night-only emissive contribution to the existing Earth material. The OpenSkyFlight implementation uses TSL and a local planar Mercator coordinate frame; port the data sampling and day/night behavior, not its TSL shader or flat-world assumptions. A licensed/data-attributed VIIRS source and a tile/texture delivery path must be configured before enabling it.
5. Reconcile the existing water shell with the new terrain tiles so the water surface cannot z-fight, obscure coastlines or become a second collision surface.
6. Validate boot, orbit-to-ground descent, horizon curvature, DEM activation/release, collision agreement, low-memory fallback and Android WebGL before generating an APK.

## Known integration constraints

- OpenSkyFlight's `GeoTerrainManager` uses three-tile to build a local projected map and scales it around a latitude. Its `AtmosphericSky` and `CityLights` import `three/tsl` and `three/webgpu`; they are not drop-in modules for this WebGL branch.
- The Takram package root is the WebGL/GLSL API. The `@takram/three-atmosphere/webgpu` entry point requires a newer Three.js WebGPU/TSL stack and is explicitly excluded.
- Black Marble is not a bundled image in this repository. Do not silently substitute Blue Marble or invent a tile endpoint. Add the real VIIRS asset/provider and attribution before enabling the feature.
- The existing global ETOPO grid remains the fallback and must be released outside the configured proximity band. Deep-space scenes must not retain high-resolution surface tiles.

## Acceptance checks

- Exactly one Three.js runtime instance; `THREE.REVISION === '171'`.
- Renderer remains `THREE.WebGLRenderer`; no `WebGPURenderer`, TSL or `three/webgpu` imports in the game path.
- No planar TileMap is added to the spherical Earth scene.
- At each tested altitude, rendered ground and collision/altitude queries agree within the defined tolerance.
- No visible horizon flattening, tile cracks, water-shell overlap or DEM seam at tile transitions.
- Atmosphere and night lights degrade gracefully when post-processing, 3D textures or network assets are unavailable.
- Existing boot/menu/gameplay and Android build tests pass.


## Stage 2 — spherical patch foundation

Implemented on `feat/spherical-geospatial-rendering`:

- `sphericalTileAdapter.js` converts XYZ/Web-Mercator tile coordinates to longitude/latitude and the existing Three.js Earth orientation.
- `sphericalTileGeometry.js` creates a geocentric BufferGeometry patch from an injected elevation sampler. It rejects missing samples instead of silently creating holes or inventing heights.
- `buildBodyTerrainTile()` in `planet.js` supplies `terrainRadiusAt()` as that sampler. This is the same radial query used by altitude and contact/collision code, so a patch cannot introduce an independent DEM interpretation.
- Headless tests cover projection, outward winding, radius preservation, and the body-to-patch integration.

Still intentionally not connected to the live scene: no quadtree scheduler, camera/horizon selection, asynchronous tile cache, edge stitching, or patch replacement of the global sphere. The current global ETOPO grid remains the authority; patches refine its existing interpolation, not its underlying source resolution. The current geometry uses radial normals; cross-tile normal continuity and terrain-gradient normals remain a later task.

The standard three-tile TileMap/TileGeometry path is not used to create ground meshes because its documented TileGeometry inherits PlaneGeometry. Only its tile/LOD and loader concepts should be adapted after the spherical scheduler and source contract are verified.


## Stage 3 — bounded spherical LOD selection

Implemented:

- `sphericalTileLod.js` selects visible Web-Mercator XYZ tiles using the camera's body-relative position, body radius, field of view, viewport height and a pixel-span split threshold.
- A conservative spherical-cap horizon test rejects tiles outside the visible limb.
- A breadth-first refinement policy prioritizes the largest projected tile and enforces a hard `maxTiles` ceiling. If a full child set does not fit, the parent is retained; it is never partially replaced.
- Proximity activation returns an empty tile set outside the configured altitude band, so deep-space frames do not allocate or retain tile geometry.
- The selector is pure: it does not fetch assets, create meshes, alter the scene or change collision. It can be tested independently of WebGL.
- Tests cover deep-space deactivation, near-surface refinement, valid XYZ bounds, polar latitude limits, horizon constraints and the tile-count ceiling.

Important boundaries:

- Web Mercator stops at +/-85.0511 degrees. The existing global sphere remains visible as the polar and far-field fallback; no artificial polar tiles are generated.
- This is a selection policy only. There is still no asynchronous tile cache, source loader, edge stitching, geomorphing, runtime scene replacement or new DEM resolution.
- The selector is deliberately not wired into the gameplay frame loop yet. That requires a tested tile lifecycle and memory-release policy so Android devices do not accumulate geometry or network assets.
- three-tile remains a dependency/reference for tile concepts; no unverified package API is called from this selector.
