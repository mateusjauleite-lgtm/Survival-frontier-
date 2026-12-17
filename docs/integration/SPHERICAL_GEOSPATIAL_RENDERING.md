# Spherical geospatial rendering integration

Branch: `feat/spherical-geospatial-rendering`
Base: `feat/earth-dem-proximity`
Renderer target: Three.js r171 / WebGL2 (no WebGPU migration).

## Dependency baseline

- `three@0.171.0`: one npm-managed runtime instance.
- `three-tile@0.11.8`: reference for tile selection/LOD concepts only; no projected TileMap is attached to the Earth.
- `@takram/three-atmosphere@0.19.1`: WebGL/GLSL implementation only.
- `postprocessing@6.39.6`: post-processing peer for the Takram WebGL aerial-perspective effect.

## Non-negotiable world contract

The existing Survival Earth remains an origin-centred spherical/radial world. Its existing terrain radius grid remains authoritative for visible ground, altitude, ETOPO, and collision.

No default `three-tile` TileMap is attached to Earth. Its projected map surface would create a second, flat ground surface. The satellite imagery path below is a material overlay on the existing SphereGeometry only.

## Stage 2 — spherical patch foundation

- `sphericalTileAdapter.js` converts XYZ/Web-Mercator coordinates to longitude/latitude and the existing geocentric orientation.
- `sphericalTileGeometry.js` builds a geocentric patch from an injected elevation sampler.
- `buildBodyTerrainTile()` samples `terrainRadiusAt()`, the same radial query used by collision and altitude.
- Tests cover projection, winding, radius preservation, and body-to-patch integration.

## Stage 3 — bounded spherical LOD selection

- `sphericalTileLod.js` selects visible Web-Mercator XYZ tiles from camera-relative position, body radius, FOV, viewport height, and projected pixel span.
- A conservative spherical-cap horizon test rejects tiles beyond the visible limb.
- Refinement prioritizes projected size and enforces a hard tile-count ceiling.
- Deep-space selection returns no tiles; the global sphere remains the polar and far-field fallback.
- The selector is pure and does not fetch, allocate geometry, or mutate the scene.

## Stage 4 — progressive satellite imagery on the existing sphere

### Source and attribution

Initial source: EOxCloudless Sentinel-2 2016 XYZ:

`https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg`

- Maximum source zoom: 13.
- License: Creative Commons Attribution 4.0 International (CC BY 4.0).
- Required visible attribution: **EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)**.
- The in-game credit links to EOxCloudless and the CC BY 4.0 deed.
- The provider is independent of the renderer so another source can be added without changing the LOD or material integration.
- Do not substitute the 2018+ EOxCloudless mosaics: those have different license terms.

### Projection and material composition

- The existing SphereGeometry UVs are equirectangular: U follows longitude and V follows latitude.
- The fragment shader converts each sphere UV back to latitude, then to Web-Mercator V. It resolves the selected XYZ tile and samples its atlas slot. This avoids creating planar meshes or reprojected terrain geometry.
- A bounded 6×4 texture atlas stores up to 24 decoded 256px tiles. Each slot has a one-pixel duplicated edge gutter to avoid linear-filter bleed between adjacent atlas slots.
- Satellite color is blended after the existing map and vertex-color stage in the MeshLambert shader. Blue Marble/procedural color remains the fallback wherever a satellite tile is absent.
- Existing vertex positions, normals, ETOPO deformation, radial queries, and collision code are not modified by the imagery layer.

### Loading and memory policy

- The existing `selectSphericalTiles()` selector is reused. No second LOD/quadtree is introduced.
- Selection refreshes at a bounded interval; tiles are prioritized by camera-facing proximity and projected size.
- At most three network/decode requests run concurrently. Requests outside the current selected set are aborted.
- `SphericalTextureCache` is separate from `SphericalTileCache`, has an LRU policy, a 40-entry ceiling, and a 10 MiB decoded-image budget. Eviction closes ImageBitmap resources.
- The GPU atlas is fixed at 1548×1032 RGBA (about 6.1 MiB). It has 24 slots and no mipmap chain; atlas slots are cleared when no longer selected.
- Outside the 300 km imagery activation band, requests are cancelled, cached decoded images are released, and the global sphere remains visible.

### Known limitations

- EOxCloudless public tile endpoints are provided without an uptime SLA and can throttle bursts. The client uses bounded concurrency and the global texture fallback.
- The 2016 mosaic has a source-resolution ceiling; zooming past source detail does not create new ground detail.
- Web Mercator does not cover the polar caps. Blue Marble remains visible above ±85.0511°.
- Atlas composition and shader sampling require a real WebGL/Android visual pass; headless tests cannot prove device-specific shader compiler behavior or visual seam quality.

## Acceptance checks

- Exactly one Three.js runtime instance; Three.js r171 and WebGL remain in use.
- No WebGPU, TSL, or planar TileMap is added to the gameplay path.
- One existing Earth sphere is rendered; satellite tiles are material samples, not geometry.
- ETOPO remains the elevation authority and the global Blue Marble/procedural image remains fallback.
- Texture cache, request concurrency, cancellation, and atlas memory are bounded.
- Existing boot/menu/gameplay, regression, build, and Android APK workflows pass.
