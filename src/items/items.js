// ============================================================================
// items.js — item/resource definition registry. Pure data + lookup.
//
// OWNS: what items exist (id, name, kind, mass, description).
// DOES NOT OWN: who holds them (inventory.js), what ship parts do (shipParts.js
//               — ship PART items reference part definitions by partId).
//
// KINDS: 'resource' (raw material), 'part' (installable ship module — has a
//        partId into shipParts.js PART_TYPES), 'fuel' (converts to ship fuel).
//
// Future agents: add crafting recipes as a new module that reads these ids;
// do not embed recipe logic in this file.
// ============================================================================

import { ITEMS_EXPANDED } from './items_expanded.js';

const BASE_ITEMS = [
  { id: 'salvage_alloy',  name: 'Liga recuperada',    kind: 'resource', mass: 4,  description: 'Sucata estrutural. Repara módulos do casco e da estrutura.' },
  { id: 'ore_regolith',   name: 'Minério de regolito',      kind: 'resource', mass: 6,  description: 'Minério lunar rico em óxidos, usado na refinação.' },
  { id: 'wiring_loom',    name: 'Chicote de fios',       kind: 'resource', mass: 1,  description: 'Condutores recuperados. Reparam módulos da cabine e de energia.' },
  { id: 'fuel_hydrazine', name: 'Cilindro de hidrazina', kind: 'fuel',    mass: 8,  fuelUnits: 25, description: 'Combustível da nave. Carregue-o no tanque pela montagem da nave.' },
  { id: 'part_engine',    name: 'Conjunto propulsor', kind: 'part', partId: 'engine',  mass: 20, description: 'Um módulo completo de propulsão principal.' },
  { id: 'part_fuel',      name: 'Módulo de tanque de combustível',  kind: 'part', partId: 'fueltank', mass: 15, description: 'Um módulo de tanque vazio.' },
  { id: 'part_power',     name: 'Célula de energia',        kind: 'part', partId: 'power',   mass: 10, description: 'Módulo de energia da nave.' },
  { id: 'part_cargo',     name: 'Compartimento de carga',         kind: 'part', partId: 'cargo',   mass: 12, description: 'Aumenta a capacidade de carga da nave.' },
  { id: 'part_hull',      name: 'Placa de casco',      kind: 'part', partId: 'hull',    mass: 14, description: 'Módulo de blindagem do casco.' },
  { id: 'part_gear',      name: 'Haste do trem de pouso', kind: 'part', partId: 'gear',   mass: 8,  description: 'Módulo do trem de pouso.' },
  { id: 'part_cockpit',   name: 'Módulo da cabine',    kind: 'part', partId: 'cockpit', mass: 18, description: 'Cabine pressurizada para um tripulante.' },
  { id: 'part_frame',     name: 'Segmento estrutural',     kind: 'part', partId: 'frame',   mass: 25, description: 'Estrutura central da nave.' },
];

export const ITEMS = [...BASE_ITEMS, ...ITEMS_EXPANDED];

const _byId = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export function getItem(id) {
  const it = _byId[id];
  if (!it) throw new Error(`Unknown item id: ${id}`);
  return it;
}
