import {
  WEB_MERCATOR_MAX_LATITUDE,
  tileGeographicBounds,
  lonLatToUnitDirection
} from './sphericalTileAdapter.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const normalize = (v) => {
  const length = Math.hypot(v.x, v.y, v.z);
  if (!(length > 0) || !Number.isFinite(length)) throw new RangeError('cameraRelative must be a finite non-zero vector.');
  return { x: v.x / length, y: v.y / length, z: v.z / length };
};

function tileCap(tile) {
  const bounds = tileGeographicBounds(tile);
  const centerLon = (bounds.west + bounds.east) * 0.5;
  const centerLat = (bounds.north + bounds.south) * 0.5;
  const center = lonLatToUnitDirection(centerLon, centerLat);
  // The z0 world tile spans all longitudes; its corners alone do not bound
  // the equatorial antipode, so use a full-sphere cap for that root.
  if (tile.z === 0) return { center, angularRadius: Math.PI };
  const midLon = (bounds.west + bounds.east) * 0.5;
  const midLat = (bounds.north + bounds.south) * 0.5;
  const corners = [
    [bounds.west, bounds.north], [bounds.east, bounds.north],
    [bounds.west, bounds.south], [bounds.east, bounds.south],
    [midLon, bounds.north], [midLon, bounds.south],
    [bounds.west, midLat], [bounds.east, midLat]
  ];
  let angularRadius = 0;
  for (const [lon, lat] of corners) {
    angularRadius = Math.max(angularRadius,
      Math.acos(clamp(dot(center, lonLatToUnitDirection(lon, lat)), -1, 1)));
  }
  // A small conservative margin covers curved tile edges between corners.
  return { center, angularRadius: Math.min(Math.PI, angularRadius * 1.05 + 1e-7) };
}

function measureTile(tile, cameraDirection, cameraDistance, bodyRadius, horizonAngle, pixelsPerRadian) {
  const cap = tileCap(tile);
  const centerDot = dot(cap.center, cameraDirection);
  const horizonVisible = centerDot >= Math.cos(Math.min(Math.PI, horizonAngle + cap.angularRadius));
  if (!horizonVisible) return null;

  const centerDistance = Math.sqrt(Math.max(1,
    cameraDistance * cameraDistance + bodyRadius * bodyRadius -
    2 * cameraDistance * bodyRadius * centerDot));
  const worldSpan = 2 * bodyRadius * Math.sin(Math.min(Math.PI / 2, cap.angularRadius));
  const pixelSpan = worldSpan / centerDistance * pixelsPerRadian;
  return { ...tile, centerDot, angularRadius: cap.angularRadius, pixelSpan };
}

/**
 * Select a bounded set of visible spherical XYZ tiles.
 *
 * The Web-Mercator domain intentionally stops at +/-85.0511 degrees. The
 * existing global sphere remains visible beneath it and therefore owns polar
 * coverage. This selector does not fetch data, allocate geometry, or mutate
 * the scene; it is deterministic and safe to call before a tile cache exists.
 */
export function selectSphericalTiles({
  cameraRelative,
  bodyRadius,
  fovDegrees = 60,
  viewportHeight = 1080,
  maxTilePixels = 180,
  minZoom = 0,
  maxZoom = 12,
  maxTiles = 96,
  activationAltitude = bodyRadius * 0.5
}) {
  if (!cameraRelative || ![cameraRelative.x, cameraRelative.y, cameraRelative.z].every(Number.isFinite)) {
    throw new TypeError('cameraRelative must contain finite x, y and z components.');
  }
  if (!Number.isFinite(bodyRadius) || bodyRadius <= 0) throw new RangeError('bodyRadius must be positive.');
  if (!Number.isFinite(fovDegrees) || fovDegrees <= 0 || fovDegrees >= 180) throw new RangeError('fovDegrees must be in (0, 180).');
  if (!Number.isFinite(viewportHeight) || viewportHeight <= 0) throw new RangeError('viewportHeight must be positive.');
  if (!Number.isFinite(maxTilePixels) || maxTilePixels <= 0) throw new RangeError('maxTilePixels must be positive.');
  if (!Number.isInteger(minZoom) || !Number.isInteger(maxZoom) || minZoom < 0 || maxZoom > 22 || minZoom > maxZoom) {
    throw new RangeError('Zoom range must be integers with 0 <= minZoom <= maxZoom <= 22.');
  }
  if (!Number.isInteger(maxTiles) || maxTiles < 1 || maxTiles > 4096) throw new RangeError('maxTiles must be an integer in [1, 4096].');
  if (!Number.isFinite(activationAltitude) || activationAltitude < 0) throw new RangeError('activationAltitude must be finite and non-negative.');

  const cameraDistance = Math.hypot(cameraRelative.x, cameraRelative.y, cameraRelative.z);
  const altitude = cameraDistance - bodyRadius;
  if (cameraDistance <= 0 || altitude < 0) {
    return { active: false, reason: 'camera-inside-body', altitude, tiles: [] };
  }
  if (altitude > activationAltitude) {
    return { active: false, reason: 'outside-proximity', altitude, tiles: [] };
  }

  const cameraDirection = normalize(cameraRelative);
  const horizonAngle = Math.acos(clamp(bodyRadius / cameraDistance, -1, 1));
  const pixelsPerRadian = viewportHeight / (2 * Math.tan(fovDegrees * Math.PI / 360));
  const root = measureTile(
    { x: 0, y: 0, z: 0 }, cameraDirection, cameraDistance,
    bodyRadius, horizonAngle, pixelsPerRadian
  );
  if (!root) return { active: true, reason: 'no-visible-mercator-tiles', altitude, tiles: [] };

  let leaves = [root];
  const locked = new Set();
  while (true) {
    let candidateIndex = -1;
    let candidateSpan = maxTilePixels;
    for (let i = 0; i < leaves.length; i++) {
      const tile = leaves[i];
      const key = `${tile.z}/${tile.x}/${tile.y}`;
      if (!locked.has(key) && tile.z < maxZoom && tile.pixelSpan > candidateSpan) {
        candidateIndex = i;
        candidateSpan = tile.pixelSpan;
      }
    }
    if (candidateIndex < 0) break;

    const parent = leaves[candidateIndex];
    const nextZoom = parent.z + 1;
    const children = [];
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const child = measureTile({
          x: parent.x * 2 + dx,
          y: parent.y * 2 + dy,
          z: nextZoom
        }, cameraDirection, cameraDistance, bodyRadius, horizonAngle, pixelsPerRadian);
        if (child) children.push(child);
      }
    }

    // Replace the parent only if the complete visible child set fits. This
    // guarantees a hard memory/geometry count ceiling without partial holes.
    if (leaves.length - 1 + children.length > maxTiles || children.length === 0) {
      // Prevent this tile from being selected again without changing its XYZ identity.
      locked.add(`${parent.z}/${parent.x}/${parent.y}`);
      continue;
    }
    leaves.splice(candidateIndex, 1, ...children);
  }

  leaves.sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
  return {
    active: true,
    reason: 'selected',
    altitude,
    horizonAngle,
    mercatorLatitudeLimit: WEB_MERCATOR_MAX_LATITUDE,
    maxTiles,
    tiles: leaves
  };
}
