# Survival Frontier

**Survival Frontier** is a browser-based 3D planetary exploration and survival game built on Three.js. This repository contains the imported gameplay codebase and its original supporting assets, tests, and local server.

## Run locally

Requirements: Node.js 18 or newer and a modern browser. Three.js and its required helper modules are vendored in this repository.

```bash
node server.js
```

Open `http://localhost:8377/`.

## Verify

```bash
npm test
```

The imported headless suite verifies the source snapshot's existing regression contracts. Passing tests do not prove every browser, mobile, multiplayer, or hosted-server behavior; those require separate runtime checks.

## Included gameplay

- Three.js rendering and camera-relative world positioning.
- Celestial bodies, planetary terrain, radial gravity and traversal.
- On-foot movement, interaction, ship flight, modular ship configuration, landing and boarding.
- Touchscreen and keyboard/mouse input, HUD, panels, inventory, crafting and pickups.
- Local save/load, world discovery and optional realtime multiplayer presence.
- Local server, desktop experiment, asset tools and automated tests.

## Technical boundaries

This import preserves the source snapshot, including experimental and legacy modules. The desktop route remains an on-hold experiment. Local saves are client-side cache, not authoritative universe persistence. Multiplayer uses realtime presence/state broadcast and is not authoritative server simulation.

## Source attribution and license

Imported from [JaronKBragg7337/SYL-Full-Game](https://github.com/JaronKBragg7337/SYL-Full-Game), source commit `8db1f2d1727a15927a6e475a7494687d8828acbb`. Original author and contributors: **Jaron K. Bragg and contributors**. The MIT license and copyright notice are preserved in [LICENSE](LICENSE). Source documentation is retained under `docs/source/`.

Survival Frontier is the public product identity of this destination repository. Source attribution remains as a legal and historical record.
