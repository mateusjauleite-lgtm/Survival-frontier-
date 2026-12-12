# AGENTS.md — Star Frontier contribution rules

This repository is the independent **Star Frontier** game project. Its public identity, scope, and integration decisions are governed by `CANON.md` and `ARCHITECTURE.md`.

## Read before changing anything

1. `CANON.md` — product identity, provenance, and project boundaries.
2. `ARCHITECTURE.md` — current runtime and intended system boundaries.
3. `docs/integration/SYL_GAME_IMPORT_PLAN.md` — import scope and validation record.
4. `docs/source/IMPORT_PROVENANCE.md` and `LICENSE` — original source attribution and legal terms.
5. `HANDOFF.md`, `DECISIONS.md`, and `ROADMAP.md` — current state and approved next steps.

Historical material under `docs/source/` records the imported project's origin. It is not an instruction to work in the source repository and does not override Star Frontier decisions.

## Product identity and provenance

- The public game name is **Star Frontier**. Use it in browser titles, startup text, menus, HUD, player-facing messages, package metadata, and public documentation.
- Do not present "Survival Frontier" or "SYL — Space You Land" as the product name.
- Preserve the original authorship, copyright notices, MIT license, and source-provenance records for Jaron K. Bragg and contributors.
- Internal legacy identifiers and historical source documents may retain their original names when changing them would break compatibility or erase provenance. Do not expose those identifiers as player-facing branding.

## Scope and integration boundaries

- This repository is independent. Do not modify Star Frontier Principal or Star Frontier Beta during work here.
- Do not import additional systems from those repositories until the imported playable baseline has been validated and the integration step is explicitly opened.
- Do not remove working gameplay features merely to simplify a refactor.
- Prefer the smallest evidenced correction. Diagnose the cause before expanding scope or changing architecture.
- Keep source code, assets, tests, and documentation consistent with the behavior actually implemented. Distinguish implemented behavior from planned architecture.

## Engineering and validation

- Inspect the target branch and current diff before editing. Work on the designated feature branch; do not make direct changes to `main`.
- Run `npm test` before and after relevant changes and report exact results.
- Validate the local server with `node server.js` and HTTP smoke checks when server, entry, or asset paths change.
- Do not claim browser, mobile-device, Android, multiplayer, or hosted deployment validation unless that specific test was actually performed.
- Preserve dependency and asset provenance. The MIT code license does not automatically license every third-party asset or vendored dependency.
- Record limitations and unresolved findings in the handoff or PR description.

## Change control

Make focused commits with clear messages. Never merge the import PR as part of a branding or validation task unless the repository owner explicitly asks for the merge.
