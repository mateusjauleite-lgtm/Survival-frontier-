// ============================================================================
// items_expanded.js — ADDITIONAL items/resources/parts for SYL.
//
// OWNS: new item definitions following the exact items.js schema.
// DOES NOT OWN: inventory, ship parts, or crafting logic.
//
// INTEGRATION: Import alongside ITEMS in items.js, or merge:
//   import { ITEMS } from './items.js';
//   import { ITEMS_EXPANDED } from './items_expanded.js';
//   const ALL_ITEMS = [...ITEMS, ...ITEMS_EXPANDED];
//
// New resource tiers:
//   Tier 1: Raw (ore, ice, scrap)
//   Tier 2: Refined (ingots, crystals, processed materials)
//   Tier 3: Manufactured (advanced parts, components)
// ============================================================================

export const ITEMS_EXPANDED = [
  // --- Tier 1: Raw Resources ---
  { id: 'titanium_ore', name: 'Minério de titânio', kind: 'resource', mass: 7, description: 'Minério vulcânico denso. Precisa ser refinado antes de ser usado na construção da nave.' },
  { id: 'water_ice', name: 'Gelo de água', kind: 'resource', mass: 5, description: 'Água congelada de luas geladas. Pode ser processada para obter hidrogênio para combustível ou suporte à vida.' },
  { id: 'crystal_matrix', name: 'Matriz cristalina', kind: 'resource', mass: 3, description: 'Formações cristalinas instáveis. Usadas em sensores e geradores de escudo.' },
  { id: 'exotic_matter', name: 'Amostra de matéria exótica', kind: 'resource', mass: 2, description: 'Material anômalo volátil. Alto valor e alto risco. Manuseie com cuidado.' },
  { id: 'scrap_electronics', name: 'Sucata eletrônica', kind: 'resource', mass: 2, description: 'Placas de circuito e processadores recuperados, ricos em elementos raros.' },
  { id: 'nickel_iron', name: 'Bloco de níquel-ferro', kind: 'resource', mass: 8, description: 'Metal bruto de asteroide. Denso e pesado, usado em ligas estruturais.' },

  // --- Tier 2: Refined Materials ---
  { id: 'titanium_ingot', name: 'Lingote de titânio', kind: 'resource', mass: 5, description: 'Titânio refinado, leve e resistente. Usado em peças avançadas do casco e dos motores.' },
  { id: 'hydrogen_cracked', name: 'Hidrogênio processado', kind: 'fuel', mass: 4, fuelUnits: 40, description: 'Combustível de hidrogênio de alta qualidade obtido do processamento de gelo. Mais eficiente que a hidrazina.' },
  { id: 'sensor_crystal', name: 'Cristal sensor', kind: 'resource', mass: 2, description: 'Matriz cristalina estabilizada. Componente essencial de sensores e módulos de varredura.' },
  { id: 'alloy_composite', name: 'Liga composta', kind: 'resource', mass: 6, description: 'Liga de titânio e níquel em camadas. Usada em blindagem pesada e estruturas reforçadas.' },
  { id: 'circuit_board', name: 'Placa de circuito', kind: 'resource', mass: 1, description: 'Placa eletrônica fabricada. Alimenta sistemas avançados da nave.' },
  { id: 'reactor_core', name: 'Núcleo do reator', kind: 'resource', mass: 12, description: 'Núcleo de fusão contido. Perigoso, mas essencial para módulos de reator.' },

  // --- Tier 3: Manufactured Parts (installable) ---
  { id: 'part_reactor', name: 'Módulo de reator de fusão', kind: 'part', partId: 'reactor', mass: 45, description: 'Geração avançada de energia. Substitui ou complementa células de energia básicas.' },
  { id: 'part_shield', name: 'Módulo gerador de escudo', kind: 'part', partId: 'shield', mass: 28, description: 'Projetor de escudo de energia. Absorve danos antes que atinjam o casco.' },
  { id: 'part_scanner', name: 'Módulo de sensores', kind: 'part', partId: 'scanner', mass: 15, description: 'Detecção e varredura de longo alcance. Essencial para exploração e comércio.' },
  { id: 'part_radiator', name: 'Módulo de radiador térmico', kind: 'part', partId: 'radiator', mass: 22, description: 'Sistema de controle térmico. Essencial para operar perto de estrelas ou durante tempestades.' },
  { id: 'part_adv_engine', name: 'Módulo de propulsor avançado', kind: 'part', partId: 'adv_engine', mass: 55, description: 'Propulsor principal de alta eficiência. Aumenta a relação empuxo-peso.' },
  { id: 'part_maneuver', name: 'Módulo de propulsor de manobra', kind: 'part', partId: 'maneuver', mass: 12, description: 'Propulsores de controle de atitude. Melhoram a rotação e a precisão do pouso.' },
  { id: 'part_weapon', name: 'Módulo de suporte de armamento', kind: 'part', partId: 'weapon', mass: 30, description: 'Suporte para armamento cinético. Preparado para combate, mas consome muita energia.' },
  { id: 'part_cargo_adv', name: 'Módulo de carga reforçado', kind: 'part', partId: 'cargo_adv', mass: 35, description: 'Contêiner de carga reforçado com blindagem integrada.' },
  { id: 'part_hull_heavy', name: 'Módulo de blindagem pesada', kind: 'part', partId: 'hull_heavy', mass: 38, description: 'Blindagem composta espessa. Aumenta a resistência, mas também a massa.' },
];
