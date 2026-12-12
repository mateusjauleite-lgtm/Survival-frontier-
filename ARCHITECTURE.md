# STAR FRONTIER — Architecture

**Status:** Imported playable foundation plus destination architecture  
**Repository:** `mateusjauleite-lgtm/Survival-frontier-`  
**Default branch:** `main`

## 1. Vision

Build an independent game foundation for one continuous, explorable universe: from Earth's surface through the atmosphere and orbit to deep space.

The Star Frontier repository is its own project. It does not inherit the runtime, directory structure, dependencies, or implementation choices of Principal or Beta by default.

## 2. Architectural principles

1. **Independent foundation.** Star Frontier owns its entry point, runtime lifecycle, data contracts, dependency graph, build configuration, and tests.
2. **No automatic imports.** Nothing is copied, synchronized, or pulled from Principal or Beta automatically.
3. **Evidence before adoption.** A candidate module must be audited, tested, and explicitly approved before integration.
4. **Contracts before implementations.** Modules communicate through documented interfaces and events rather than reaching into one another's internals.
5. **Explicit dependencies.** Every dependency must have a clear owner and purpose. Avoid duplicate libraries and circular dependencies.
6. **Progressive world streaming.** Load and refine nearby world content incrementally. Surface, atmosphere, orbit, and space transitions should not require a blocking loading screen.
7. **Mobile-aware runtime.** Memory, CPU, GPU, battery, network use, and device capability must be considered from the beginning.
8. **Small, verifiable changes.** Establish one working foundation at a time; do not introduce speculative systems before they are needed.

## 3. Initial system boundaries

### Core Runtime
Owns application startup and shutdown, frame scheduling, lifecycle, capability detection, memory budgets, diagnostics, and system registration.

It provides shared contracts and services. It must not absorb gameplay rules belonging to other systems.

### World Engine
Owns planetary surface representation, terrain, elevation data, oceans, atmosphere, collision surfaces, and local-world level of detail.

It exposes world queries and streaming requests through stable interfaces.

### Character Runtime
Owns character identity within a session, spawn state, movement, camera attachment, interaction, and character persistence.

It must not assume that an account, player profile, and in-world character are the same entity.

### Space Engine
Owns celestial-body representations and simulation data for planets, moons, stars, nebulae, and black holes.

It provides coordinate and spatial data through defined interfaces; it does not own ship controls or character behavior.

### Ship Runtime
Owns ship entities, flight and maneuvering, ship interiors, boarding, landing, and transport.

It consumes world and space services through contracts rather than directly controlling their internal implementations.

### Universe Streaming
Coordinates spatial continuity and progressive availability across surface, atmosphere, orbit, and deep space.

It manages streaming priorities, handoff boundaries, residency budgets, and transition state. It does not become a second world renderer or duplicate the simulation owned by World Engine or Space Engine.

## 4. Cross-system communication

- Each system declares the interfaces it provides and the services it requires.
- Prefer typed contracts, commands, and events over direct access to another system's private state.
- Core Runtime owns registration and lifecycle orchestration, not every system's implementation.
- Avoid circular dependencies. If two systems need to communicate, introduce a narrow shared contract or route the interaction through an agreed coordinator.
- Shared data formats and coordinate conventions must be documented before systems begin exchanging spatial data.
- Asynchronous work must support cancellation, failure reporting, and stale-result rejection.

## 5. Proposed repository layout

This is a logical starting layout, not a commitment to create every directory immediately.

```text
/
├── ARCHITECTURE.md
├── README.md
├── docs/
│   ├── decisions/
│   ├── integration/
│   └── milestones/
├── src/
│   ├── app/
│   ├── core-runtime/
│   ├── world-engine/
│   ├── character-runtime/
│   ├── space-engine/
│   ├── ship-runtime/
│   └── universe-streaming/
├── tests/
│   ├── contracts/
│   └── integration/
└── tools/
```

Directories should be introduced when their first implementation is approved. Do not create empty scaffolding simply to make the tree look complete.

## 6. Integration policy: Principal and Beta

Principal and Beta are reference projects and potential sources of candidate modules, not dependencies of Survival.

For each candidate module:

1. Identify its source repository, branch, commit, and version.
2. Record its purpose, ownership, dependencies, and runtime assumptions.
3. Inspect its entry points, data contracts, side effects, and platform requirements.
4. Identify duplicated responsibilities and conflicts with Star Frontier's system boundaries.
5. Run the relevant tests or reproduce the claimed behavior where possible.
6. Decide whether to adopt, adapt, defer, or reject it.
7. Record the decision and rationale in `docs/integration/` or an architecture decision record.
8. Integrate only the approved module through a reviewed change.

No module is approved merely because it builds in its source project. No source project is modified as part of Star Frontier integration work.

## 7. First playable milestone

**Goal:** launch the application, render Earth as a 3D globe, approach the surface, and begin exploration with a controllable character.

Acceptance criteria:

- The app starts reliably on the target mobile device.
- Earth is visible in 3D with a working camera.
- Camera approach from globe view to the surface is continuous and responsive.
- Surface content can refine progressively without a blocking loading screen.
- A character can spawn, move, and interact with the initial environment.
- Runtime diagnostics expose frame rate and basic memory/device information.
- Missing or delayed streamed content does not crash the session or leave invalid references.

Ships, orbital gameplay, and deep-space content are later milestones. Their interfaces should be anticipated, but their full implementations are not prerequisites for this first playable build.

## 8. Performance and resilience

- Establish device capability profiles and configurable memory budgets.
- Prioritize content by distance, visibility, and gameplay relevance.
- Release or downgrade resources that are no longer needed.
- Keep expensive generation and data processing off the critical render path where possible.
- Handle network and asset failures without invalidating the active world state.
- Measure performance on the actual target device; do not rely only on desktop benchmarks.

## 9. Architecture decision records

Material decisions that affect system boundaries, dependencies, coordinate systems, persistence, rendering, or streaming should be recorded in `docs/decisions/`.

Each record should state the context, decision, alternatives considered, consequences, and date. Revisit decisions when new evidence justifies a change.

## 10. Current status and next steps

The repository now contains the imported playable Three.js foundation in addition to this destination architecture. The imported snapshot includes traversal, character movement, ship flight/building, HUD, inventory, crafting, local saves, and optional realtime presence. These features are inherited V1 behavior and are not proof that the proposed server-authoritative universe architecture is implemented. No systems from Star Frontier Principal or Star Frontier Beta have been imported.

Recommended sequence:

1. Complete the branding, provenance, dependency, and license audit for the imported playable baseline.
2. Re-run the imported regression suite and local server smoke checks.
3. Perform browser and target-device testing when the required environments are available.
4. Record the actual runtime boundaries and remaining limitations.
5. Only after baseline approval, audit candidate modules from Principal and Beta against the integration policy.

**Change-control rule:** diagnose and correct the smallest evidenced cause first. Expand scope or change architecture only when evidence shows that the current boundary is insufficient and the change is approved.
