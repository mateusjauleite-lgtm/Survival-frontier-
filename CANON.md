# Survival Frontier — Project Canon

## Product identity

The public product name is **Survival Frontier**. Browser titles, menus, HUD, player-facing messages, package metadata, and public presentation must use this identity.

## Engine and platform

Survival Frontier is a browser-based 3D game built on the permanent Three.js engine. Mobile browsers and touchscreen input are first-class targets; desktop browsers use the same responsive gameplay entry at `index.html`.

## Imported foundation and provenance

The gameplay foundation was imported from [JaronKBragg7337/SYL-Full-Game](https://github.com/JaronKBragg7337/SYL-Full-Game), source commit `8db1f2d1727a15927a6e475a7494687d8828acbb`.

Original author and contributors: **Jaron K. Bragg and contributors**. The imported source is licensed under MIT; the original copyright and license terms remain in `LICENSE`. Historical source documents, including the original canon and architecture, are preserved under `docs/source/`.

The imported source's locked v3.0.1 universe Bible remains unmodified as source material. Its SHA-256 is:

`347b809e9205a574f94b4c624f92f8588fdb74dccafd596585068a54138d57ec`

## Authority and boundaries

1. This document governs Survival Frontier's public identity and destination-level product decisions.
2. `ARCHITECTURE.md` governs destination architecture and integration boundaries.
3. `docs/source/` contains historical source-project documentation and attribution; it does not override Survival Frontier identity.
4. Imported code and source tests are evidence of existing behavior, not proof that every feature is production-ready.
5. Do not integrate Star Frontier systems until the imported gameplay baseline has been validated and approved.
6. Preserve continuous traversal and avoid introducing blocking loading screens as a convenience.

## Validation truth

Headless tests validate only the contracts they exercise. Browser, mobile-device, multiplayer-service, persistence, and hosted-server behavior require separate verification.
