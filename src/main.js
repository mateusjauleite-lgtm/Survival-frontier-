// ============================================================================
// main.js — bootstrap + game loop wiring ONLY.
//
// OWNS: system construction order, the per-frame update order, camera views,
//       input->action routing, pickup spawning, and gameplay-loop events
//       (discovery, first launch, landings). NOTHING ELSE.
// DOES NOT OWN: any system's internals. If you are adding logic here that
//       belongs to a system, put it in that system's file instead. the project keeps
//       bootstrap wiring separate from owned system logic.
//
// PER-FRAME ORDER (deliberate):
//   input → player/ship physics → traversal state → camera → interactions →
//   HUD → floating-origin sync (engine) → render.
// ============================================================================

import * as THREE from 'three';
import { Engine, Input } from './core/engine.js';
import { BODIES, getBody } from './world/bodies.js';
import { buildBodyVisual, buildStarfield, zoneWorldPos, upAt, dominantBody, updateEarthElevationForPosition } from './world/planet.js';
import { SphericalTextureManager } from './world/earth/sphericalTextureManager.js';
import { SphericalTerrainTileManager } from './world/earth/sphericalTerrainTileManager.js';
import { loadJauRegionalWorld } from './world/earth/jauRegionalWorld.js';
import { WorldState } from './world/worldState.js';
import { Traversal, MODE, PHASE } from './world/traversal.js';
import { Player } from './player/player.js';
import { Ship } from './ship/ship.js';
import { applyStarterDamage } from './ship/shipBuilder.js';
import { FactionState } from './factions/factions.js';
import { Inventory } from './inventory/inventory.js';
import { getItem } from './items/items.js';
import { UI } from './ui/ui.js';
import { initTouch } from './ui/touch.js';
import { Settings } from './ui/settings.js';
import * as SaveSystem from './save/save.js';
import { PICKUPS } from './world/pickups.js';
import { Multiplayer } from './multiplayer/multiplayer.js';
import { DevTools } from './dev/devTools.js';
import { Tuner } from './dev/tuner.js';
import { ColliderDebug } from './dev/colliderDebug.js';
import { CivilTransport } from './world/civilTransport.js';
import { initLighting, updateLighting } from './render/lighting.js';
import { enableShadows } from './render/props.js';
import { createStartupExperience } from './ui/startupExperience.js';
import { createSpaceEngineAssetMessage, receiveSpaceEngineAsset } from './world/spaceEngineAssetBridge.js';
import './ui/startup.css';

async function bootStarFrontier() {

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
const startupExperience = createStartupExperience({ documentRef: document });
startupExperience.start();
startupExperience.updateProgress({ status: 'running', currentStage: 'interface-visible', progress: 5 });
await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

const canvas = document.getElementById('game-canvas');
const engine = new Engine(canvas);
const input = new Input(canvas);

const factionState = new FactionState();
const worldState = new WorldState();
const inventory = new Inventory();
const traversal = new Traversal(BODIES, worldState);

const settings = new Settings();

// World visuals: every body always exists and renders (second-body
// coexistence). Floating origin keeps the numbers safe, not scene swaps.
for (const body of BODIES) {
  const { group } = buildBodyVisual(body, factionState.byId);
  engine.scene.add(group);
  engine.trackWorldObject({ worldPos: body._centerV, object3d: group });
}

// Progressive EOxCloudless imagery is isolated while the base Earth renderer
// is being verified on Android. Keep the implementation available, but do not
// patch the primary terrain material until shader compilation is validated.
const ENABLE_EOX_SATELLITE_OVERLAY = false;
const earthBody = BODIES.find(body => body.id === 'earth');
let earthTextureManager = null;
if (ENABLE_EOX_SATELLITE_OVERLAY) {
  try {
    earthTextureManager = new SphericalTextureManager({
      body: earthBody,
      material: earthBody._earthDemRuntime.bodyMesh.material,
      renderer: engine.renderer
    });
  } catch (error) {
    console.warn('[Earth] Satellite imagery is unavailable; retaining the global texture.', error);
  }
}
const earthCameraRelative = new THREE.Vector3();
let earthTerrainTileManager = null;
if (earthBody?._group && earthBody?._earthDemRuntime?.bodyMesh) {
  try {
    earthTerrainTileManager = new SphericalTerrainTileManager({
      body: earthBody,
      bodyMesh: earthBody._earthDemRuntime.bodyMesh,
      parent: earthBody._group,
      activationAltitude: 300_000,
      maxTiles: 48,
      maxZoom: 12,
      maxTilePixels: 180,
      segments: 16,
      skirtDepth: 50,
      buildsPerFrame: 4
    });
  } catch (error) {
    console.warn('[Earth] Spherical terrain tiles are unavailable; retaining the global Earth mesh.', error);
  }
}
startupExperience.updateProgress({ status: 'running', currentStage: 'regional-earth-data', progress: 36 });
const jauRegionalWorld = await loadJauRegionalWorld({
  body: earthBody,
  parent: earthBody?._group,
  onStatus: state => {
    if (state?.state === 'ready' || state?.state === 'failed') {
      console.info('[Earth] Jaú regional world status:', state);
    }
  }
});
startupExperience.updateProgress({ status: 'running', currentStage: 'device-capabilities', progress: 42 });
const stars = buildStarfield();
stars.material.fog = false; // stars live above any atmosphere
engine.scene.add(stars); // camera-anchored (position 0), rotates with nothing

// Lighting/atmosphere: warm sun + sky bounce + shadows + altitude-reactive
// fog and sky color (render/lighting.js owns the whole mood system).
const lighting = initLighting(engine, settings);

// Decorative deep-space clutter was removed for the V2 substrate: 40-60
// Math.random() rocks, tetrahedra, and satellites with no ID, no seed, no
// collision, and no reason to be where they were. Real asteroids are celestial
// BODIES (rustholm, ironcore) and are untouched. See src/world/spaceProps.js.

// Player + ship at the Fortis outpost spawn.
const homeBody = getBody('earth');
const spawnZone = homeBody.landingZones.find((z) => z.id === homeBody.spawn.zoneId);
const player = new Player(engine, input, BODIES);
player.placeAt(zoneWorldPos(homeBody, spawnZone, 0.2));
// Face the parked ship (local east — see ship placement below) and tilt the
// view slightly down so the pad/horizon reads immediately on a small planet.
player.yaw = Math.PI / 2;
player.pitch = -0.12;

const ship = new Ship(engine, BODIES);
player.shipRef = ship; // solid hull: the player collides with (and can stand on) the ship
{
  const padDir = spawnZone._dirV.clone();
  const shipPos = zoneWorldPos(homeBody, spawnZone, 1.95);
  // Park the ship ~18 m from the player on the pad.
  shipPos.addScaledVector(new THREE.Vector3(1, 0, 0).cross(padDir).normalize(), 18);
  ship.placeAt(shipPos, upAt(homeBody, shipPos));
  applyStarterDamage(ship);
}
startupExperience.updateProgress({ status: 'running', currentStage: 'input-modes', progress: 68 });

// ---------------------------------------------------------------------------
// Pickups — salvage crates the player gathers (F).
//
// These SURVIVED the V2 substrate cleanup while the settlements, roads, and
// space clutter did not, and the difference is the whole point: a pickup
// carries state. It has a stable id, a fixed placement, an item, and a
// collected-flag that the save round-trips. The town did not carry anything.
//
// What was retired is the obsolete PRESENTATION — an emissive glowing cube
// floating half a metre off the ground, which read as arcade dressing and
// claimed a material identity it did not have. The marker below is deliberately
// plain and provisional: a measured 0.8 m box, no emissive, named with its own
// entity id so the scene graph carries identity (ROADMAP Phase 1: "define
// stable entity/template/material IDs").
//
// It is NOT the target asset. Under PHYSICAL_WORLD_CONTRACT.md a crate becomes
// a real component assembly with mass, volume, composition, custody, and
// conserved contents. Until that exists, this stays a marker and is labelled
// as one rather than being dressed up.
// ---------------------------------------------------------------------------
const PICKUP_SIZE_M = 0.8;        // measured marker edge length, metres
const pickupEntities = new Map(); // id -> { worldPos, mesh, itemId, trackEntry }
function spawnPickups(collectedSet) {
  for (const p of PICKUPS) {
    if (collectedSet.has(p.id) || pickupEntities.has(p.id)) continue;
    const body = getBody(p.bodyId);
    const zone = body.landingZones.find((z) => z.id === p.zoneId);
    // Offset direction on the sphere, then sit on the analytic ground.
    const up = zone._dirV;
    const east = new THREE.Vector3(0, 1, 0).cross(up);
    if (east.lengthSq() < 1e-6) east.set(1, 0, 0);
    east.normalize();
    const north = up.clone().cross(east).normalize();
    const dir = up.clone()
      .addScaledVector(east, p.east / body.radius)
      .addScaledVector(north, p.north / body.radius).normalize();
    const worldPos = zoneWorldPos(body, { _dirV: dir }, 0.5);

    const item = getItem(p.itemId);
    const color = item.kind === 'fuel' ? 0xb26a00 : item.kind === 'part' ? 0x4a7fa8 : 0x8a7364;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(PICKUP_SIZE_M, PICKUP_SIZE_M, PICKUP_SIZE_M),
      new THREE.MeshLambertMaterial({ color })
    );
    // Stable entity identity on the scene node, not just in the Map.
    mesh.name = `pickup:${p.id}`;
    mesh.userData.entityId = p.id;
    mesh.userData.itemId = p.itemId;
    mesh.userData.presentation = 'substrate-marker';
    engine.scene.add(mesh);
    const trackEntry = engine.trackWorldObject({ worldPos, object3d: mesh });
    pickupEntities.set(p.id, { worldPos, mesh, itemId: p.itemId, trackEntry });
  }
}

function removePickup(id) {
  const e = pickupEntities.get(id);
  if (!e) return;
  engine.untrackWorldObject(e.trackEntry);
  engine.scene.remove(e.mesh);
  pickupEntities.delete(id);
}

// ---------------------------------------------------------------------------
// Civil transport fleet — 3 public passenger transports staggered on the route.
// ---------------------------------------------------------------------------
const civilTransportFleet = [
  new CivilTransport(engine, BODIES, { startStopIndex: 0, phaseOffset: 0 }),
  new CivilTransport(engine, BODIES, { startStopIndex: 2, phaseOffset: 10 }),
  new CivilTransport(engine, BODIES, { startStopIndex: 4, phaseOffset: 20 }),
];
for (const t of civilTransportFleet) t.nudgeIfOverlappingPlayer(player);

// ---------------------------------------------------------------------------
// The `game` composition object — what save.js and ui.js see.
// ---------------------------------------------------------------------------
const game = {
  engine, input, player, ship, civilTransportFleet, inventory, worldState, factionState, traversal,
  settings,
  pickupsCollected: new Set(),
  applyLoadedMode(mode) {
    traversal.mode = mode === 'PILOTING' ? MODE.PILOTING : MODE.ON_FOOT;
    player.setVisible(traversal.mode === MODE.ON_FOOT);
    // Re-sync pickups with the loaded collected-set.
    for (const id of [...pickupEntities.keys()]) {
      if (game.pickupsCollected.has(id)) removePickup(id);
    }
    spawnPickups(game.pickupsCollected);
  },
};

spawnPickups(game.pickupsCollected);
player.civilTransportFleet = civilTransportFleet;
const multiplayer = new Multiplayer({ engine, player, ship, traversal, civilTransportFleet });
const ui = new UI(document.getElementById('ui-root'), game);

// Space Engine -> World Engine handoff probe. The model is visual-only:
// Earth's existing DEM remains authoritative for ground, altitude and collision.
const verdantMessage = createSpaceEngineAssetMessage({
  assetId: 'verdant-world-test-v1',
  url: './assets/space-engine/Verdant_World.glb',
  bodyId: earthBody.id
});
game.spaceEngineTransfer = { state: 'sent', message: verdantMessage };
receiveSpaceEngineAsset({
  message: verdantMessage,
  earthBody,
  onStatus: (status) => {
    game.spaceEngineTransfer = status;
    console.info('[Space Engine -> World Engine]', status);
    if (status.state === 'ready') {
      ui.showToast('SPACE ENGINE → WORLD ENGINE: Verdant World recebido. Teste visual ativo; colisão continua na Earth.', 6500);
    }
  }
}).catch((error) => {
  game.spaceEngineTransfer = { state: 'failed', error: error.message };
  console.error('[Space Engine -> World Engine] Verdant World transfer failed:', error);
  ui.showToast('Falha ao receber Verdant World. Earth original preservada.', 6500);
});
const devTools = new DevTools(game, ui, input, BODIES);
const tuner = new Tuner(input, engine); // F8 — Jaron's no-AI-usage tuning panel
const colliderDebug = new ColliderDebug(engine, input, BODIES, ship); // F7 — see the physics

// Debug handle for agents/console: inspect any system live (window.game.ship
// etc.). Read-only by convention — mutate through system APIs only.
window.game = game;

// Touch controls (phones/tablets): activates only on touch devices and routes
// through the same Input as the keyboard. See src/ui/touch.js.
const touchActive = initTouch(input, document.getElementById('ui-root'));
if (touchActive) ui.hideHelp();
startupExperience.updateProgress({ status: 'running', currentStage: 'input-modes', progress: 88 });

// ---------------------------------------------------------------------------
// World events → player-facing feedback + faction hooks.
// ---------------------------------------------------------------------------
worldState.on((name, payload) => {
  if (name === 'bodyDiscovered') {
    ui.showToast(`NOVO CORPO CELESTE DESCOBERTO: <b>${getBody(payload).name}</b>`, 4500);
  }
  if (name === 'zoneDiscovered') {
    for (const body of BODIES) {
      const zone = body.landingZones.find((z) => z.id === payload);
      if (!zone) continue;
      let msg = `NOVA ZONA DESCOBERTA: <b>${zone.name}</b>`;
      const metFaction = factionState.meet(zone.factionId);
      if (metFaction) {
        factionState.adjustStanding(metFaction.id, 5);
        msg += `<br><br>Contato com facção: <b>${metFaction.name}</b> — ${metFaction.archetype}`;
      }
      if (zone.discovery) {
        inventory.add(zone.discovery.resourceItemId, 3);
        msg += `<br>Recuperado: 3x ${getItem(zone.discovery.resourceItemId).name}. <i>${zone.discovery.note}</i>`;
      }
      ui.showCenter(msg, 6500);
      SaveSystem.save(game); // discovery is a checkpoint
    }
  }
});

traversal.on((name, payload) => {
  if (name === 'phase') {
    if (payload === PHASE.SPACE && !worldState.flags.launchedOnce) {
      worldState.setFlag('launchedOnce');
      ui.showCenter('YOU ARE IN SPACE.<br><span class="dim">Open M — pick a body, burn toward it, then brake (X) and descend.</span>', 6000);
    }
  }
  if (name === 'enteredShip') ui.showToast(input.touchMode
    ? 'Pilotagem. Analógico esquerdo controla o voo · direito inclina a nave.'
    : 'Pilotagem. W/S avançar/recuar · A/D deslocar · Q/R inclinar · ↑/↓ inclinar nariz.', 4500);
});

ship._onCrash = (impact) => {
  ui.showToast(`<span class="bad">HARD IMPACT ${impact.toFixed(0)} m/s — modules damaged. Check the builder (B).</span>`, 5000);
};

// ---------------------------------------------------------------------------
// Input routing (press events; held keys are read inside system ticks).
// ---------------------------------------------------------------------------
input.onPress('KeyE', () => {
  if (ui.anyPanelOpen()) return;
  const carrying = getCarryingTransport();
  if (carrying) {
    if (carrying.disembark(player)) {
      const stop = carrying.currentStop();
      worldState.discoverBody(stop.bodyId);
      worldState.discoverZone(stop.zoneId);
      ui.showToast(`Desembarcou em ${stop.label}.`, 2600);
    } else {
      ui.showToast(`Em trânsito para ${carrying.destinationLabel()}. Aguarde a atracação.`, 2400);
    }
    return;
  }
  if (traversal.mode === MODE.ON_FOOT) {
    const boardable = civilTransportFleet.find((t) => t.canBoard(player));
    if (boardable) {
      boardable.board(player);
      ui.showCenter(`BOARDED CIVIL TRANSPORT<br><span class="dim">Next stop: ${boardable.destinationLabel()}. Press E to disembark after docking.</span>`, 4800);
      return;
    }
    if (traversal.canEnterShip(player, ship)) traversal.enterShip(player, ship);
  } else if (traversal.canExitShip(ship)) {
    traversal.exitShip(player, ship);
  } else {
    ui.showToast('Pouse antes de sair da cabine.', 2000);
  }
});

input.onPress('KeyF', () => {
  if (traversal.mode !== MODE.ON_FOOT || ui.anyPanelOpen()) return;
  for (const [id, e] of pickupEntities) {
    if (player.worldPos.distanceTo(e.worldPos) < 4.5) {
      inventory.add(e.itemId, 1);
      game.pickupsCollected.add(id);
      ui.showToast(`Coletado: <b>${getItem(e.itemId).name}</b>`, 2200);
      removePickup(id);
      break;
    }
  }
});

input.onPress('KeyG', () => {
  if (traversal.mode === MODE.PILOTING && !ship.landed) {
    ship.gearDown = !ship.gearDown;
    ui.showToast(`Landing gear ${ship.gearDown ? 'DOWN' : 'UP'}`, 1500);
  }
});

input.onPress('KeyB', () => {
  if (traversal.mode === MODE.PILOTING || player.worldPos.distanceTo(ship.worldPos) < 12) {
    ui.togglePanel('ship');
  } else {
    ui.showToast('Aproxime-se da nave para abrir a montagem.', 2000);
  }
});
input.onPress('KeyI', () => ui.togglePanel('inv'));
input.onPress('KeyM', () => ui.togglePanel('map'));
input.onPress('KeyO', () => ui.togglePanel('settings'));
input.onPress('KeyH', () => ui.toggleHelp());
input.onPress('Escape', () => ui.closePanels());
input.onPress('KeyC', () => { chaseCam = !chaseCam; });

let shipInteriorView = false;
let transportInteriorView = false;

input.onPress('KeyV', () => {
  if (traversal.mode === MODE.PILOTING) {
    shipInteriorView = !shipInteriorView;
    ui.showToast(shipInteriorView ? 'Visão interna' : 'Visão da cabine', 1500);
  } else if (getCarryingTransport()) {
    transportInteriorView = !transportInteriorView;
    ui.showToast(transportInteriorView ? 'Visão interna do transporte' : 'Câmera do passageiro', 1500);
  }
});

input.onPress('KeyT', () => {
  if (traversal.mode === MODE.PILOTING) {
    ship.toggleDoor();
    ui.showToast(`Ship door ${ship.doorOpen ? 'OPEN' : 'CLOSED'}`, 1500);
  } else if (getCarryingTransport()) {
    const t = getCarryingTransport();
    t.toggleDoor();
    ui.showToast(`Transport door ${t.doorOpen ? 'OPEN' : 'CLOSED'}`, 1500);
  }
});

function getCarryingTransport() {
  for (const t of civilTransportFleet) if (t.passenger) return t;
  return null;
}

input.onPress('F5', () => {
  if (getCarryingTransport()) {
    ui.showToast('Aguarde o transporte civil atracar antes de salvar.', 2500);
    return;
  }
  ui.showToast(SaveSystem.save(game).msg, 2000);
});
input.onPress('F9', () => {
  const res = SaveSystem.load(game);
  ui.showToast(res.msg, 2500);
});

// ---------------------------------------------------------------------------
// Camera views.
// ---------------------------------------------------------------------------
let chaseCam = true; // piloting: chase (3rd person) vs cockpit; C toggles
let cameraPoseInitialized = false;
const camPos = new THREE.Vector3(), camQuat = new THREE.Quaternion();
const _cv = new THREE.Vector3(), _cq = new THREE.Quaternion(), _cm = new THREE.Matrix4();
const _shipCamUp = new THREE.Vector3(), _shipCamFwd = new THREE.Vector3(), _shipCamViewUp = new THREE.Vector3(), _shipCamTarget = new THREE.Vector3();
const _refY = new THREE.Vector3(0, 1, 0), _refX = new THREE.Vector3(1, 0, 0);
const _east = new THREE.Vector3(), _north = new THREE.Vector3(), _fwd = new THREE.Vector3(), _right = new THREE.Vector3();
const _tmpV = new THREE.Vector3(), _tmpV2 = new THREE.Vector3(), _zero = new THREE.Vector3();

function updateCamera(dt) {
  const carrying = getCarryingTransport();
  if (carrying) {
    if (transportInteriorView) {
      carrying.interiorCameraPose(camPos, camQuat);
    } else {
      carrying.passengerCameraPose(camPos, camQuat);
    }
  } else if (traversal.mode === MODE.ON_FOOT) {
    player.cameraPose(camPos, camQuat);
  } else if (traversal.mode === MODE.PILOTING && shipInteriorView) {
    // Interior walk view: fixed position inside ship, can look around with mouse.
    _cv.set(0, 0.5, -2).applyQuaternion(ship.quaternion);
    camPos.copy(ship.worldPos).add(_cv);
    // Build look direction from player yaw/pitch in world space.
    const body = dominantBody(BODIES, ship.worldPos);
    const up = upAt(body, ship.worldPos, _shipCamUp);
    const ref = Math.abs(up.y) < 0.95 ? _refY : _refX;
    const east = _east.crossVectors(ref, up).normalize();
    const north = _north.crossVectors(up, east).normalize();
    const fwd = _fwd.copy(north).multiplyScalar(Math.cos(player.yaw))
      .addScaledVector(east, Math.sin(player.yaw)).normalize();
    const right = _right.crossVectors(fwd, up).normalize();
    const lookFwd = _tmpV.copy(fwd).applyAxisAngle(right, player.pitch);
    _cm.lookAt(_zero.set(0, 0, 0), _tmpV2.copy(lookFwd), up);
    camQuat.setFromRotationMatrix(_cm);
  } else {
    // Ship views: offsets in ship space, world math in f64.
    if (chaseCam) {
      // Locked chase rig: follow the ship's real 3D nose, but keep the camera
      // upright to the planet unless the nose is nearly vertical.
      const body = dominantBody(BODIES, ship.worldPos);
      const up = upAt(body, ship.worldPos, _shipCamUp);
      _shipCamFwd.set(0, 0, 1).applyQuaternion(ship.quaternion);
      if (_shipCamFwd.lengthSq() < 1e-6) _shipCamFwd.set(0, 0, 1);
      _shipCamFwd.normalize();
      _shipCamViewUp.copy(up).addScaledVector(_shipCamFwd, -up.dot(_shipCamFwd));
      if (_shipCamViewUp.lengthSq() < 1e-6) {
        _shipCamViewUp.set(0, 1, 0).applyQuaternion(ship.quaternion)
          .addScaledVector(_shipCamFwd, -_shipCamViewUp.dot(_shipCamFwd));
      }
      if (_shipCamViewUp.lengthSq() < 1e-6) _shipCamViewUp.copy(up);
      _shipCamViewUp.normalize();
      camPos.copy(ship.worldPos)
        .addScaledVector(_shipCamFwd, -24)
        .addScaledVector(up, 10);
      _shipCamTarget.copy(ship.worldPos)
        .addScaledVector(_shipCamFwd, 24)
        .addScaledVector(up, 1.4);
      _cm.lookAt(camPos, _shipCamTarget, _shipCamViewUp);
      camQuat.setFromRotationMatrix(_cm);
    } else {
      _cv.set(0, 1.35, 2.1).applyQuaternion(ship.quaternion);
      camPos.copy(ship.worldPos).add(_cv);
      camQuat.copy(ship.quaternion);
      // Cockpit looks forward: ship forward is +Z, camera looks -Z → flip.
      camQuat.multiply(_flipY);
    }
  }
  // Snap the first active frame to a valid player/ship pose. The render camera
  // starts at (0,0,0), Earth's center; lerping from there leaves it underground.
  if (!cameraPoseInitialized) {
    engine.cameraWorldPos.copy(camPos);
    engine.camera.quaternion.copy(camQuat);
    cameraPoseInitialized = true;
  } else {
    engine.cameraWorldPos.lerp(camPos, Math.min(1, 14 * dt));
    engine.camera.quaternion.slerp(camQuat, Math.min(1, 14 * dt));
  }
}
const _flipY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

// ---------------------------------------------------------------------------
// Ship pilot controls (read per frame).
// ---------------------------------------------------------------------------
const controls = { pitch: 0, yaw: 0, roll: 0, thrustUp: false, brake: false, mouseSensitivity: settings.get('mouseSens'), touchCameraSensitivity: settings.get('touchSens'), shipSensitivity: settings.get('shipSens') };

function readShipControls(dt) {
  // Assisted ship piloting:
  // W/S or stick up/down = forward/reverse movement.
  // A/D or stick left/right = lateral movement.
  // Q/R or right attitude stick X = turn-bank.
  // ArrowUp/ArrowDown or right attitude stick Y = pitch in high flight/space.
  // Camera/look input owns camera rotation separately.
  const touchThrottle = input.touchShipThrottle || 0;
  const keyForward = (input.down('KeyW') ? 1 : 0) - (input.down('KeyS') ? 1 : 0);
  const assistForward = input.touchMode ? touchThrottle : keyForward;
  ship.throttle = Math.max(0, assistForward);

  const keyRoll = (input.down('KeyR') ? 1 : 0) - (input.down('KeyQ') ? 1 : 0);
  const keyPitch = (input.down('ArrowDown') ? 1 : 0) - (input.down('ArrowUp') ? 1 : 0);
  // Touch attitude tuning: the right ATTITUDE stick was too swingy on
  // phone (bank whipped around, nose pitch felt twitchy). These scalars tame the
  // touch attitude inputs ONLY — keyboard inputs go through the else
  // branch untouched, and the shared rate constants in ship.js are unchanged.
  // Tune these two numbers for touch feel; keyboard/mouse uses the same client.
  const MOBILE_BANK_AUTHORITY = 0.35;  // bank/turn swing on phone (lowered from 0.5 — still felt too hard)
  const MOBILE_PITCH_AUTHORITY = 0.55; // nose up/down on phone (was effectively 1.0)
  const shipBank = input.touchMode ? (input.touchShipBank || 0) * MOBILE_BANK_AUTHORITY * controls.shipSensitivity : keyRoll;
  const shipPitch = input.touchMode ? (input.touchShipPitch || 0) * MOBILE_PITCH_AUTHORITY * controls.shipSensitivity : keyPitch;
  const keySide = (input.down('KeyD') ? 1 : 0) - (input.down('KeyA') ? 1 : 0);
  const assistStrafe = input.touchMode ? (input.touchShipYaw || 0) * controls.shipSensitivity : keySide;
  const descend = input.down('KeyZ');
  const touchAutoLift = input.touchMode && input.touchJoystickActive && !descend;

  controls.pitch = shipPitch;
  controls.yaw = shipBank * 0.65;
  controls.roll = shipBank;
  controls.thrustUp = input.down('Space') || touchAutoLift;
  controls.descend = descend;
  controls.brake = input.down('KeyX') || input.down('ControlLeft') || input.down('ControlRight');
  controls.assist = true;
  controls.mobileAssist = input.touchMode;
  controls.assistForward = assistForward;
  controls.assistStrafe = assistStrafe;

  // Mobile takeoff assist: if the player is throttling up from the ground, add
  // vertical lift until the hull is safely away from terrain. This prevents the
  // phone controls from scraping the ship into a "hard impact" loop.
  if (ship.landed && !descend && (ship.throttle > 0.12 || controls.brake || touchAutoLift)) {
    controls.thrustUp = true;
  }

  // Takeoff moment: on the ground, ready, thrusting up => leave the surface.
  if (ship.landed && !descend && (controls.thrustUp || Math.abs(assistForward) > 0.12)) {
    if (!ship.stats.ready) {
      ui.showToast('<span class="bad">Ship not flight-ready. Open the builder (B).</span>', 2500);
      ship.throttle = 0;
    } else if (ship.fuel <= 0) {
      ui.showToast('<span class="bad">No fuel. Load hydrazine at the builder (B).</span>', 2500);
      ship.throttle = 0;
    } else {
      ship.landed = false;
      const up = upAt(dominantBody(BODIES, ship.worldPos), ship.worldPos, _cv);
      ship.velocity.addScaledVector(up, 3);
      ship.gearDown = true;
    }
  }
}

// ---------------------------------------------------------------------------
// Zone-discovery check: landing inside a zone's angular radius discovers it.
// ---------------------------------------------------------------------------
function checkZoneDiscovery() {
  if (traversal.mode !== MODE.PILOTING || !ship.landed) return;
  const body = ship.dominant();
  if (!body) return;
  const dir = _cv.subVectors(ship.worldPos, body._centerV).normalize();
  for (const zone of body.landingZones) {
    const ang = Math.acos(Math.min(1, Math.max(-1, dir.dot(zone._dirV))));
    if (ang < zone.angularRadius * 1.4) {
      if (worldState.discoverZone(zone.id) && body.id !== 'earth') {
        worldState.setFlag('landedAway');
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Interaction prompt (on foot).
// ---------------------------------------------------------------------------
function updatePrompt() {
  if (ui.anyPanelOpen()) { ui.hidePrompt(); return; }
  const carrying = getCarryingTransport();
  if (carrying) {
    ui.showPrompt(carrying.isDocked()
      ? `E — desembarcar em ${carrying.currentStop().label}   ·   V — mudar visão   ·   T — abrir/fechar porta`
      : `A bordo do transporte civil → ${carrying.destinationLabel()}   ·   V — mudar visão`);
    return;
  }
  if (traversal.mode === MODE.ON_FOOT) {
    const boardable = civilTransportFleet.find((t) => t.canBoard(player));
    if (boardable) {
      ui.showPrompt(`E — embarcar no transporte civil → ${boardable.destinationLabel()}`);
      return;
    }
    for (const [, e] of pickupEntities) {
      if (player.worldPos.distanceTo(e.worldPos) < 4.5) {
        ui.showPrompt(`F — coletar ${getItem(e.itemId).name}`);
        return;
      }
    }
    if (traversal.canEnterShip(player, ship)) { ui.showPrompt('E — entrar na nave   ·   B — montar nave'); return; }
    if (player.worldPos.distanceTo(ship.worldPos) < 12) { ui.showPrompt('B — montar nave'); return; }
  } else if (ship.landed) {
    ui.showPrompt(touchActive
      ? 'E — sair da nave   ·   analógico — decolar   ·   V — câmera interna   ·   T — porta'
      : 'E — sair da nave   ·   Espaço — decolar (se pronta)   ·   V — câmera interna   ·   T — porta');
    return;
  } else if (traversal.mode === MODE.PILOTING) {
    ui.showPrompt('V — câmera interna   ·   T — abrir/fechar porta');
    return;
  }
  ui.hidePrompt();
}

function discoverCivilStopIfDocked() {
  for (const t of civilTransportFleet) {
    if (t.passenger && t.isDocked()) {
      const stop = t.currentStop();
      if (stop.bodyId !== 'earth') worldState.setFlag('landedAway');
      worldState.discoverBody(stop.bodyId);
      worldState.discoverZone(stop.zoneId);
    }
  }
}

// ---------------------------------------------------------------------------
// Main update registration (order matters — see header).
// ---------------------------------------------------------------------------
let saveTimer = 0;
let gameplayPaused = true;
engine.addUpdater((dt) => {
  if (gameplayPaused) { input.endFrame(); return; }
  updateLighting(lighting, engine, BODIES);
  const panelsOpen = ui.anyPanelOpen() || devTools.anyPanelOpen() || tuner.anyPanelOpen();
  controls.mouseSensitivity = settings.get('mouseSens');
  controls.touchCameraSensitivity = settings.get('touchSens');
  controls.shipSensitivity = settings.get('shipSens');

  const carrying = getCarryingTransport();
  for (const t of civilTransportFleet) t.tick(dt, player);

  if (carrying) {
    ship.tick(dt, false, null);
    // Allow look-around while passenger (interior or exterior view).
    if (input.lookActive) {
      player.yaw += input.mouseDX * 0.0023 * (input.touchMode ? controls.touchCameraSensitivity : controls.mouseSensitivity);
      player.pitch -= input.mouseDY * 0.0023 * (input.touchMode ? controls.touchCameraSensitivity : controls.mouseSensitivity);
      player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
    }
  } else if (traversal.mode === MODE.PILOTING) {
    if (!panelsOpen) readShipControls(dt);
    ship.tick(dt, !panelsOpen, controls);
    player.worldPos.copy(ship.worldPos); // pilot rides inside
    // Look-around while in interior view or normal cockpit.
    if (input.lookActive) {
      player.yaw += input.mouseDX * 0.0023 * controls.mouseSensitivity;
      player.pitch -= input.mouseDY * 0.0023 * controls.mouseSensitivity;
      player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
    }
  } else {
    const devFlying = devTools.tick(dt, !panelsOpen && input.lookActive);
    if (!devFlying) {
      player.mouseSensitivity = input.touchMode ? controls.touchCameraSensitivity : controls.mouseSensitivity;
      player.tick(dt, !panelsOpen && input.lookActive);
    }
    ship.tick(dt, false, null);
  }

  const earthFocusPosition = traversal.mode === MODE.PILOTING || carrying ? ship.worldPos : player.worldPos;
  updateEarthElevationForPosition(homeBody, earthFocusPosition);

  traversal.tick(player, ship, { worldPos: engine.cameraWorldPos });
  updateCamera(dt);
  // Spherical terrain patches refine the same radial grid queried by
  // collision. The global Earth mesh stays underneath while replacement
  // tiles are generated over several frames.
  if (earthTerrainTileManager) {
    try {
      earthCameraRelative.subVectors(engine.cameraWorldPos, earthBody._centerV);
      earthTerrainTileManager.update({
        cameraRelative: earthCameraRelative,
        fovDegrees: THREE.MathUtils.radToDeg(engine.camera.fov),
        viewportHeight: engine.renderer.domElement.clientHeight || window.innerHeight
      });
    } catch (error) {
      console.error('[Earth] Spherical terrain tile update failed; retaining the global mesh.', error);
      const failedManager = earthTerrainTileManager;
      earthTerrainTileManager = null;
      try {
        failedManager.dispose();
      } catch (disposeError) {
        console.warn('[Earth] Spherical terrain cleanup failed.', disposeError);
      }
    }
  }
  // Satellite imagery is an optional visual layer. A tile/LOD failure must
  // never abort the gameplay updater (Engine.start schedules the next frame
  // only after the updater returns). Keep the base Earth material and gameplay
  // running if this enhancement encounters a runtime error.
  if (ENABLE_EOX_SATELLITE_OVERLAY && earthTextureManager) {
    try {
      earthTextureManager.update({
        cameraRelative: earthCameraRelative.subVectors(engine.cameraWorldPos, earthBody._centerV),
        fovDegrees: THREE.MathUtils.radToDeg(engine.camera.fov),
        viewportHeight: engine.renderer.domElement.clientHeight || window.innerHeight
      });
    } catch (error) {
      console.error('[Earth] Satellite imagery update failed; disabling this optional layer.', error);
      const failedManager = earthTextureManager;
      earthTextureManager = null;
      try {
        failedManager.dispose();
      } catch (disposeError) {
        console.warn('[Earth] Satellite imagery cleanup failed; base gameplay remains active.', disposeError);
      }
    }
  }
  checkZoneDiscovery();
  discoverCivilStopIfDocked();
  updatePrompt();
  ui.refreshHUD();
  multiplayer.update(dt);

  // Autosave every 60 s of play.
  saveTimer += dt;
  if (saveTimer > 60) {
    saveTimer = 0;
    if (!getCarryingTransport()) SaveSystem.save(game);
  }

  input.endFrame();
});

// ---------------------------------------------------------------------------
// Start.
// ---------------------------------------------------------------------------
document.getElementById('boot-msg')?.remove();
await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
startupExperience.updateProgress({ status: 'ready', progress: 100 });
startupExperience.stop();
document.getElementById('loading-screen')?.classList.add('sf-hidden');
const mainMenu = document.getElementById('sf-main-menu');
const startGameButton = document.getElementById('sf-start-game');
const returnMenuButton = document.getElementById('sf-return-menu');
startGameButton?.addEventListener('click', () => {
  mainMenu?.classList.add('sf-hidden');
  returnMenuButton?.classList.remove('sf-hidden');
  gameplayPaused = false;
  ui.hideHelp();
});
returnMenuButton?.addEventListener('click', () => {
  ui.closePanels();
  ui.hidePrompt();
  ui.hideHelp();
  gameplayPaused = true;
  returnMenuButton.classList.add('sf-hidden');
  mainMenu?.classList.remove('sf-hidden');
});
mainMenu?.classList.remove('sf-hidden');
if (SaveSystem.hasSave()) {
  ui.showToast('Salvamento encontrado — pressione F9 para continuar ou comece uma nova exploração.', 6000);
}
engine.start();

}

bootStarFrontier().catch(error => {
  console.error('Falha ao iniciar STAR FRONTIER:', error);
  const status = document.getElementById('loading-status');
  const stage = document.getElementById('loading-stage-name');
  if (status) status.textContent = 'Não foi possível concluir a inicialização. Verifique o registro do sistema.';
  if (stage) stage.textContent = 'Inicialização interrompida';
  const screen = document.getElementById('loading-screen');
  if (screen) screen.dataset.bootState = 'failed';
});
