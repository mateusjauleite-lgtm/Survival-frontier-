# DECISIONS.md — Current Implementation Decisions

`CANON.md` and the locked canon sources outrank this file. Earlier decisions
that pointed toward Unreal/Unity, a separate desktop product, surface-only
terrain, or client-local world authority are superseded as of 2026-08-15. Their
history remains visible in git, `HANDOFF.md`, and `CHANGELOG.md`.

## Product and delivery

1. **Three.js is the current game runtime.** Star Frontier is currently delivered as a
   browser game from this repository. Unreal Engine and Unity are not target runtimes.
2. **One responsive client.** `index.html` is the product entry for phone and
   desktop browsers. Phone/touch is primary and full fidelity. `desktop.html`
   is a preserved, on-hold legacy experiment.
3. **Canonical public route.** The game is hosted at
   `(no public hosted URL has been established for this repository)`. The game repository owns
   source; the Heartbeat repository contains the deployed mirror.
4. **No assumed mobile downgrade.** Performance changes require measurements on
   the deployed game and the target physical device. Optimize the measured
   bottleneck without removing state-bearing physical detail.

## World and physics

5. **f64 hierarchical positions and local rendering remain.** Camera-relative
   Three.js rendering is retained. Gameplay/entity state never lives only in a
   mesh transform.
6. **Planet scale is reopened before permanent geology.** V1 uses deliberately
   compressed bodies. V2 must choose one coherent relationship among radius,
   gravity/mass, crust, atmosphere, terrain, and travel pacing before authoring
   persistent underground worlds.
7. **The V1 radial height shell is legacy.** Its visual/collision agreement is a
   valuable principle, but it cannot represent caves or material volume. V2
   uses versioned procedural geology plus sparse persistent edits.
8. **Matter is conserved.** Digging, dumping, cratering, construction, cargo,
   salvage, and manufacturing use measured material lots and custody. A planet
   is not empty below its outer mesh.
9. **Macro and local physics are separated.** Global planetary/ship motion uses
   explicit f64 integration. Measured rigid-body simulation may run inside
   rebased local islands for cargo, vehicles, articulated assemblies, and
   detached parts. A float32 solver never owns planetary coordinates.
10. **Physical damage uses component graphs.** Scalar HP may remain as migration
    data, but accepted V2 damage is location-, material-, energy-, and
    connection-aware. Significant detached parts persist as entities.

## Authority and persistence

11. **The server decides truth.** V1 localStorage and client simulation are not
    canonical persistence. V2 validates commands and owns economy, assets,
    custody, territory, governance, enforcement, damage, construction, and
    terrain.
12. **Audit is append-only.** Consequential corrections use compensating events,
    never hidden mutation or deleted history.
13. **AI Director is proposal-only.** It has no direct write authority. Custodian
    and YOM planners are deterministic and capability-bounded.
14. **Stable V1 IDs and saves are migrated explicitly.** Compatibility does not
    require preserving wrong semantics; it requires versioned migration and
    honest handling.

## World construction and assets

15. **V1 surface dressing is disposable.** Generated buildings, roads, nature,
    pickup cubes, and fake desktop GLBs are not approved V2 assets.
16. **The canonical nine factions replace invented placeholders.** V1 IDs remain
    only until a migration maps them to approved canon.
17. **Spatial function precedes final art.** Sites declare destinations,
    footprints, access, doors, docks, utilities, supports, and clearance; roads
    and buildings derive from that measured graph.
18. **Every reachable-looking building is physically coherent.** Interiors,
    exterior, apertures, collision, navigation, pressure zones, and support use
    one blueprint.
19. **Asset quality is mechanically assembled and provenance-recorded.** V2
    assets use real dimensions, component-specific PBR materials, readable
    silhouettes, secondary/tertiary detail, state-driven motion, and CC0 source
    records for external textures.

## Development process

20. **Historical docs are not current instructions.** Old handoffs/changelog
    entries remain unchanged and are explicitly subordinate to `CANON.md`.
21. **The current vendored Three.js/no-build setup is revisable.** It is useful
    while simple; workers, WASM, bundling, KTX2, and other web tooling may be
    introduced when they solve measured needs.
22. **V1 tests protect V1 behavior only.** V2 completion additionally requires
    authority, conservation, replay/reconnect, physical-observability, and
    public-device acceptance tests.
23. **No unsafe shared-origin staging.** `/games/syl-test/` is not an approved V2
    preview until its saves, backend state, and deployment are genuinely
    isolated from production.


## 2026-12-17 — planetary metre scale and solar lighting

24. **Runtime world units are metres (1:1).** Earth uses its mean radius of
    6,371,000 m. The former compressed V1 body registry is migrated with one
    global factor so body positions/radii and landing-zone angular footprints
    remain mutually consistent. Character, ship, pickup, collision, movement
    and force dimensions already authored in metres are not multiplied again.
25. **Surface gravity uses the body's physical reference value.** Where
    `realGravity` is present, it is the runtime surface acceleration in m/s²;
    inverse-square falloff remains in the existing f64 integrator.
26. **Large spherical surfaces use local render origins.** Active terrain tiles
    and the Jaú Blender-OSM/OSM patch store small local vertex coordinates and
    carry their geocentric offset on the parent transform. This preserves
    float32 detail on a full-radius Earth while collision and rendering keep
    the same radial elevation sampler.
27. **The Sun is a real-scale star reference.** Solar radius (696,340 km),
    Earth distance (1 AU), and apparent angular diameter drive the lighting
    direction and camera-relative visible disc. Ambient and hemisphere fill
    remain active so direct sunlight below the horizon does not black out the
    world. The current daylight reference is 35° above the Jaú horizon.
28. **Jaú spawn validation is geospatial, not a name-only edit.** The starter
    point is the OSM-tagged Praça da República (Jardim de Baixo) candidate,
    with regional SRTM elevation and the promoted Blender-OSM GLB. OSM land
    cover is a candidate signal; visual inspection on the Android device is
    still required before calling the site accepted.


29. **Starter gunship propulsion is now dimensioned in kg and N.** The
    legacy prototype registry's mass/thrust placeholders were calibrated to a
    several-hundred-tonne craft with high-thrust ascent and an advanced
    100 km/s sublight cruise envelope. Vacuum drag is near-frictionless;
    atmospheric density decays exponentially with an 8.5 km Earth scale height.
    Fuel remains an abstract propellant unit, not a full chemical/thermal
    propulsion simulation.
30. **The gameplay Moon route clears the Earth from the Jaú starter region.**
    Its prior staging vector pointed through the planet. The new vector is
    55° above the Jaú horizon and preserves the previous scaled transfer
    distance, so the automated surface-to-space-to-Moon transfer is valid.
    Aethelgard and Cryos were moved together to keep their gravity field out
    of the Earth–Moon starter region.
31. **Full-scale camera and local geometry.** The camera far plane now reaches
    20,000 km for near-orbit views. Global terrain collision uses radial
    interpolation of the shared height grid; local high-zoom tiles and the
    Jaú patch use the same sampler in local-origin frames, avoiding the
    hundreds-of-metres chord sagitta of a low-resolution 6,371 km sphere.
