# CLAUDE.md — Star Frontier repository guide

This file provides repository-specific guidance for any coding assistant.

**Project:** Star Frontier  
**Repository:** `mateusjauleite-lgtm/Survival-frontier-`  
**Active import branch:** `integration/syl-game-import`

Read `AGENTS.md`, `CANON.md`, and `ARCHITECTURE.md` before making changes. Original source documentation and attribution are retained under `docs/source/`; they are historical provenance, not instructions to modify the source repository.

## Run and verify

- Start the local game server: `node server.js`
- Local URL: `http://localhost:8377/`
- Run regression tests: `npm test`
- The current client uses Three.js modules vendored in `lib/`.

## Identity and attribution

- All player-facing and public product branding must say **Star Frontier**.
- Do not use Survival Frontier or SYL — Space You Land as the public game name.
- Preserve Jaron K. Bragg and contributors' original attribution, copyright, MIT license, and source provenance.
- Keep legacy code identifiers when renaming them would risk runtime compatibility; they are not public branding.

## Repository boundaries

- This repository is independent from Star Frontier Principal and Star Frontier Beta.
- Do not change either repository during this task.
- Do not import Principal/Beta systems until the current imported gameplay baseline is validated.
- Keep the existing playable features intact. Make focused, evidence-based changes.
- Treat architecture proposals as plans unless implemented code and tests demonstrate otherwise.

## Runtime facts and limitations

- The imported client currently runs as a browser-based Three.js game.
- Existing local saves and realtime presence are not proof of authoritative universe persistence or multiplayer simulation.
- The imported snapshot does not include an Android/Capacitor build configuration.
- Do not claim browser, physical-device, Android, or hosted-service validation without actually running it.

## Completion checklist

1. Relevant automated tests pass and exact totals are recorded.
2. The local server and required HTTP resources respond successfully.
3. Branding and source attribution are checked separately.
4. Asset/dependency licensing and provenance are reviewed.
5. The complete branch diff is inspected.
6. The PR remains unmerged until the owner reviews the evidence.
