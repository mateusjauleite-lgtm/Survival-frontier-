// ============================================================================
// bodies.js — DATA-DRIVEN celestial body registry. Pure data, no code logic.
//
// OWNS: the definition of every planet/moon/body in the game.
// DOES NOT OWN: meshes (planet.js), gravity math (planet.js), game state
//               (worldState.js), or faction data (factions.js — referenced by id).
//
// V1 registry contract: the universe contains many data-driven bodies. There is
// never just "the planet" — every body is data, and the way one body is built
// is the reusable pattern for all of them. ADD A BODY = ADD AN ENTRY HERE.
// Nothing else in the codebase needs to change.
//
// WORLD SCALE (2026-12-17): 1 runtime unit = 1 metre. The V1 body registry
// was authored in a compressed scale where Earth radius was 3,000 units.
// The single conversion below expands every body's position/radius and
// converts landing-zone angular footprints back to their original metre size.
// Player, ship, collision dimensions, speeds and forces are already authored
// in metres, m/s and m/s² and therefore remain 1:1. Earth is now 6,371,000 m.
//
// FIELDS:
//   id, name          — stable id (save files use it) and display name
//   position          — world-space center [x,y,z] in meters (f64)
//   radius            — base terrain radius in game meters
//   surfaceGravity    — m/s² at the surface (inverse-square falls off above)
//   colors            — { low, mid, high, water? } terrain vertex-color ramp
//   atmosphere        — null, or { color, height (m), density 0..1 }
//   terrain           — { seed, amplitude (m), octaves, freq } for math3d.fbm
//   seaLevel          — null or meters above base radius (renders water shell)
//   ownerFactionId    — faction ownership hook (factions.js)
//   landingZones      — [{ id, name, dir:[x,y,z] (unit-ish, normalized at load),
//                         angularRadius (rad), flatten:true, structures?, factionId?,
//                         discovery? { resourceItemId, note } }]
//   spawn             — optional { zoneId } starting location for the player
//   realRadiusKm, realGravity, lore — design-intent record + flavor
// ============================================================================

import { BODIES_EXPANDED } from './bodies_expanded.js';

const BASE_BODIES = [
  {
    id: 'earth',
    name: 'Terra',
    position: [0, 0, 0],
    radius: 3000,
    surfaceGravity: 9.81,
    realRadiusKm: 6371, realGravity: 9.81,
    colors: { low: 0x2e4a2f, mid: 0x4a5d3a, high: 0x8d8d84, water: 0x1a3a5c },
    atmosphere: { color: 0x6ab7ff, height: 100000, density: 1.0 },
    terrain: { seed: 1337, amplitude: 90, octaves: 6, freq: 3.0 },
    seaLevel: 0,
    ownerFactionId: 'fortis',
    landingZones: [
      {
        id: 'fortis_outpost',
        name: 'Posto Fortis — Jardim de Baixo, Jaú',
        // OSM green-land candidate: Praça da República (Jardim de Baixo),
        // near -22.2946200, -48.5548995. The OSM park tag is a candidate,
        // not proof of grass, dryness or obstacle clearance; the APK must be
        // visually checked. Player, ship and Fortis starter pickups share it.
        // Direction convention: -cos(lon)cos(lat), sin(lat), sin(lon)cos(lat).
        dir: [-0.6124218472639626, -0.37936928223059424, -0.6935549211804639],
        angularRadius: 0.045,
        flatten: true,
        factionId: 'fortis',
        structures: 'outpost',
        discovery: null,
      },
      {
        id: 'earth_relay_south',
        name: 'Estação de comunicação abandonada',
        dir: [0.3, -0.9, 0.4],
        angularRadius: 0.035,
        flatten: true,
        factionId: null,
        structures: 'relay',
        discovery: { resourceItemId: 'salvage_alloy', note: 'Equipamentos de comunicação anteriores à guerra. Foram saqueados, mas ainda há materiais recuperáveis.' },
      },
      {
        id: 'fortis_salvage_yard',
        name: 'Pátio de sucata Fortis',
        dir: [0.04802, 0.99812, -0.03814],
        angularRadius: 0.028,
        flatten: true,
        factionId: 'fortis',
        structures: 'depot',
        discovery: { resourceItemId: 'fuel_hydrazine', note: 'Reserva da Fortis deixada para pilotos isolados.' },
      },
      {
        id: 'fortis_civil_terminal',
        name: 'Terminal civil Fortis — Linha da Terra',
        dir: [0.16, 0.982, 0.09],
        angularRadius: 0.034,
        flatten: true,
        factionId: 'fortis',
        structures: 'transit',
        discovery: { resourceItemId: 'wiring_loom', note: 'As equipes de transporte público mantêm peças eletrônicas sobressalentes para manutenção da linha.' },
      },
    ],
    spawn: { zoneId: 'fortis_outpost' },
    lore: 'Lar. O Império Militarista Fortis controla a linha de postos avançados do norte.',
  },
  {
    id: 'moon',
    name: 'Lua',
    position: [26000, 6000, -14000],
    radius: 950,
    surfaceGravity: 1.62,
    realRadiusKm: 1737.4, realGravity: 1.62,
    colors: { low: 0x5a5a60, mid: 0x77777d, high: 0x9a9aa0 },
    atmosphere: null,
    terrain: { seed: 4242, amplitude: 55, octaves: 5, freq: 4.0 },
    seaLevel: null,
    ownerFactionId: null, // contested — first faction to build here claims it
    landingZones: [
      {
        id: 'tranquility_pad',
        name: 'Campo de pouso da Tranquilidade',
        dir: [-0.4, 0.7, 0.59],
        angularRadius: 0.06,
        flatten: true,
        factionId: 'meridian',
        structures: 'beacon',
        discovery: { resourceItemId: 'ore_regolith', note: 'Farol de pesquisa da Meridian. O regolito é rico em óxidos.' },
      },
      {
        id: 'tranquility_transit_hub',
        name: 'Centro civil da Tranquilidade',
        dir: [-0.32, 0.73, 0.61],
        angularRadius: 0.07,
        flatten: true,
        factionId: 'meridian',
        structures: 'transit',
        discovery: { resourceItemId: 'ore_regolith', note: 'A Meridian mantém um terminal público de transporte ao lado da área de pesquisa.' },
      },
    ],
    spawn: null,
    lore: 'Cinza, silenciosa e disputada. A Meridian Combine instalou o primeiro farol.',
  },
  {
    id: 'rustholm',
    name: 'Rustholm (Asteroid)',
    position: [-30000, -9000, 26000],
    radius: 320,
    surfaceGravity: 0.45,
    realRadiusKm: 220, realGravity: 0.11,
    colors: { low: 0x5c3a28, mid: 0x7a4a2e, high: 0x93613c },
    atmosphere: null,
    terrain: { seed: 9001, amplitude: 60, octaves: 5, freq: 5.0 },
    seaLevel: null,
    ownerFactionId: 'freeport',
    landingZones: [
      {
        id: 'freeport_claim',
        name: 'Freeport Claim 7',
        dir: [0.8, 0.5, -0.3],
        angularRadius: 0.09,
        flatten: true,
        factionId: 'freeport',
        structures: 'beacon',
        discovery: { resourceItemId: 'fuel_hydrazine', note: 'Syndicate fuel cache. They will remember if you take it.' },
      },
      {
        id: 'freeport_transit_dock',
        name: 'Freeport Transit Dock',
        dir: [0.68, 0.61, -0.22],
        angularRadius: 0.1,
        flatten: true,
        factionId: 'freeport',
        structures: 'transit',
        discovery: { resourceItemId: 'fuel_hydrazine', note: 'Freeport sells spare seats and spare propellant from the same dock.' },
      },
    ],
    spawn: null,
    lore: 'A captured rock the Freeport Syndicate runs fuel through. Third body proving the registry scales.',
  },
];

export const BODIES = [...BASE_BODIES, ...BODIES_EXPANDED];

// One migration factor keeps the old playable system layout and relative body
// proportions intact while moving it into the documented metre-based runtime.
// Earth is the calibration reference; no per-asset scaling is applied to
// characters, ships, pickups, terrain relief or physical interactions.
export const WORLD_SCALE_FACTOR = 6371000 / 3000;
export const WORLD_UNIT_METERS = 1;

const BODY_LAYOUT_MULTIPLIERS = Object.freeze({
  // Keep Aethelgard and its moon Cryos outside the Earth–Moon gravity region
  // after the real-scale migration; their legacy staging coordinates were
  // authored for a 3 km Earth and would otherwise dominate the Moon's gravity.
  aethelgard: 4,
  cryos: 4
});

for (const body of BODIES) {
  const layoutMultiplier = BODY_LAYOUT_MULTIPLIERS[body.id] ?? 1;
  body.position = body.position.map(value => value * WORLD_SCALE_FACTOR * layoutMultiplier);
  body.radius *= WORLD_SCALE_FACTOR;
  if (Number.isFinite(body.realGravity)) body.surfaceGravity = body.realGravity;
  for (const zone of body.landingZones) {
    zone.angularRadius /= WORLD_SCALE_FACTOR;
  }
}

// Place the gameplay Moon above the Jaú starter horizon while preserving its
// existing scaled orbital distance. The old prototype vector pointed through
// the Earth from the starter pad, making a direct transfer intersect the planet.
const starterMoon = BODIES.find(body => body.id === 'moon');
if (starterMoon) {
  const lat = -22.29462 * Math.PI / 180;
  const lon = -48.5548995 * Math.PI / 180;
  const up = [
    -Math.cos(lon) * Math.cos(lat),
    Math.sin(lat),
    Math.sin(lon) * Math.cos(lat)
  ];
  const east = [Math.sin(lon), 0, Math.cos(lon)];
  const elevation = 55 * Math.PI / 180;
  const direction = up.map((value, i) =>
    value * Math.sin(elevation) + east[i] * Math.cos(elevation));
  const length = Math.hypot(...direction);
  const distance = Math.hypot(...starterMoon.position);
  starterMoon.position = direction.map(value => value / length * distance);
}

export function getBody(id) {
  const b = BODIES.find((x) => x.id === id);
  if (!b) throw new Error(`Unknown body id: ${id}`);
  return b;
}
