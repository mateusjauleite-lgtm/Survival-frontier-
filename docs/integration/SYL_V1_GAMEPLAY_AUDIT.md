# SYL V1 Gameplay Audit — Survival Frontier

**Date:** 2026-12-12  
**Source:** https://github.com/JaronKBragg7337/SYL-Full-Game  
**Source branch:** main  
**Source license:** MIT — Copyright (c) 2026 Jaron K. Bragg  
**Scope:** read-only audit of reusable gameplay techniques. No source files or assets have been copied.

## Executive decision

SYL V1 is a useful playable reference, not a drop-in foundation. Its README explicitly describes V1 as a planetary-traversal prototype being replaced by V2 and identifies several V1 systems as migration debt. Survival should adopt isolated techniques only after adapting them to its own contracts.

## Verified source files

| File | Source blob |
|---|---|
| README.md | 6d1726434dfcbd8ad22190a8340ad307fffd00ed |
| package.json | d1dab932bddf8cdd06f99b9564e6ff51023db4d5 |
| src/player/player.js | 96e6b9b854d057a519ff3620bac923cbc4ed6767 |
| src/ui/touch.js | 48559b4d2fc2b1c17af48a85f92e1b5d702b362b |
| src/save/save.js | fetched from source main |
| src/core/engine.js | f26ecc3e9e73499dc50f11fa89ee9891a01c8d1b |
| src/world/traversal.js | 87de5011ec17ebcad5c8ad09cef0c4001e0fa80e |
| src/ship/ship.js | c8fdda24c89d9fe60bfce80b0ab5fb0e593a92a3 |
| LICENSE | 661e7390692c62d9e84f16dc250a3a8a3610b3a8 |
| docs/assets/ASSET_PROVENANCE.md | 1811d722cfedd7491ddc8bc13216eee1d07fff45 |

## Gameplay assessment

### Candidate for adaptation

- **Radial character movement:** local tangent movement, radial up vector, gravity and surface-relative camera orientation. Strong gameplay reference, but its grounding depends on SYL's analytic shell terrain and must be replaced by Survival's World Engine contact queries.
- **Touch input translation:** joystick and touch buttons are translated into shared virtual input state. The reusable idea is separating device input from gameplay semantics. The current implementation directly touches DOM, global window.game and a polling interval; do not transplant unchanged.
- **Floating origin:** simulation positions remain JavaScript-number precision and rendered objects are camera-relative. Valuable for planetary scale, but it belongs in Survival Core/Space contracts and must be designed consistently across character, ship and celestial entities.
- **Continuous traversal state machine:** surface/space/landing state transitions are useful as behavior reference. Rebuild against Survival's Universe Streaming contracts; do not import the V1 implementation as-is.
- **Ship control model:** modular ship state and flight control are worth deeper review after character/world contracts exist. Keep ship runtime separate from character and world ownership.

### Do not adopt as authoritative systems

- **V1 terrain:** radial analytic shell, not solid volumetric terrain; unsuitable as the final world collision/terrain model.
- **V1 save:** client-authored localStorage payload. It is a migration cache, not authoritative universe persistence.
- **V1 multiplayer:** client visibility/broadcast only, not server-authoritative simulation.
- **V1 map dressing/factions/damage:** README marks scattered dressing, placeholder factions, localStorage authority, client-broadcast multiplayer and randomized scalar ship damage as migration debt.
- **Legacy desktop assets:** explicitly marked legacy/on-hold and not approved production assets.

## Licensing and provenance

The repository LICENSE is MIT. Code reuse/modification/distribution is permitted provided the copyright and license notice are retained with copies or substantial portions.

This does **not** establish permission for every bundled asset or third-party dependency. SYL's own asset provenance policy requires per-asset source, creator, license, evidence date and checksum. The inspected manifest includes legacy generated desktop assets and labels them legacy; they are not approved for Survival. No asset is approved for copying on the basis of the repository MIT license alone.

package.json declares MIT and no npm runtime dependencies. Three.js is vendored under lib; its exact upstream license/version and any notices must be preserved and verified before copying that library.

## Android / mobile findings

SYL documents touch controls and mobile as a primary target. Its engine caps device pixel ratio at 2 by default and supports optional high-fidelity shadows. Survival must not inherit those settings blindly: establish a lower mobile profile, measure on the Galaxy A34, and make antialiasing, pixel ratio, shadows and render scale configurable. The README's device verification is the source author's claim, not a verified Survival/A34 test.

## Survival integration order

1. Define and test Survival Core lifecycle, frame scheduling and input contracts.
2. Establish World Engine spatial/contact queries and Space Engine coordinate conventions.
3. Implement/adapt radial character locomotion against Survival world queries.
4. Add touch controls as an input adapter, not as gameplay logic.
5. Add floating-origin rendering once entity and coordinate contracts are stable.
6. Add continuous surface/atmosphere/orbit traversal.
7. Adapt ship flight and boarding after the world/character interfaces are working.
8. Keep persistence and multiplayer out of the client-authoritative V1 design.

## Current decision

**Adopt as design references:** radial movement, input abstraction, floating-origin technique, traversal state-machine concepts, and modular ship behavior.

**Adapt before use:** all gameplay modules and touch controls.

**Reject for direct import:** V1 shell terrain, localStorage as universe truth, client-broadcast multiplayer, legacy desktop assets and placeholder world dressing.

**No gameplay code or assets have been imported in this audit commit.** The next implementation slice should be a minimal Survival-owned Core Runtime and input contract, followed by one character movement prototype. Each slice must build and have focused tests before the next is added.
