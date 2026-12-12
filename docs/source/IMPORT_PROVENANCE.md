# Imported source provenance

- Destination product: **Star Frontier**
- Source repository: https://github.com/JaronKBragg7337/SYL-Full-Game
- Source ref: `main`
- Source commit: `8db1f2d1727a15927a6e475a7494687d8828acbb`
- Imported snapshot: 88 tracked source files (all blobs in the source Git tree), preserving file modes and paths except source README and architecture guide, retained under this directory to avoid overwriting destination-owned documentation.
- Source license: MIT, Copyright (c) 2026 Jaron K. Bragg.
- License text: preserved verbatim at repository root in `LICENSE`.

## Preservation and rebranding

The source README and source architecture document are preserved here as `SYL_V1_README.md` and `SYL_ARCHITECTURE.md`. The root README, browser title/boot screen, gameplay welcome label, desktop experiment labels, package metadata and server log use the Star Frontier identity. Internal CSS selectors and multiplayer protocol identifiers were not renamed where doing so could change behavior.

## Asset and dependency notes

The source snapshot includes vendored Three.js and helper modules, three generated desktop GLB assets, an asset manifest, and an asset-provenance policy. The source policy classifies the desktop GLBs as legacy generated experiments, not approved production assets. The MIT license is preserved; third-party asset/dependency rights remain subject to their own notices and licenses where applicable.

## Runtime boundaries

The import is a source-code transfer, not proof of successful runtime behavior. Source documentation describes the desktop route as on hold, localStorage saves as a legacy client cache, and multiplayer as non-authoritative realtime presence/state broadcast. The original test suite and CI workflow are included for verification.

The imported canon materials under `docs/canon/` retain their original filenames and source wording because they are provenance-bearing design references used by the import's traceability checks. They do not define the public product name.
