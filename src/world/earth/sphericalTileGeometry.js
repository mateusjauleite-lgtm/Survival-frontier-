import * as THREE from 'three';
import { tileUvToLonLat, lonLatToUnitDirection } from './sphericalTileAdapter.js';

// Builds one geocentric terrain patch. The caller supplies the authoritative
// elevation sampler (meters above the body's base radius). No planar mesh,
// independent DEM interpretation, or collision surface is created here.
export function buildSphericalTileGeometry({
  tile,
  baseRadius,
  elevationAt,
  segments = 32,
  elevationScale = 1
}) {
  if (!Number.isFinite(baseRadius) || baseRadius <= 0) {
    throw new RangeError('baseRadius must be a positive finite number.');
  }
  if (typeof elevationAt !== 'function') {
    throw new TypeError('elevationAt must be the authoritative radial elevation sampler.');
  }
  if (!Number.isInteger(segments) || segments < 2 || segments > 256) {
    throw new RangeError('segments must be an integer in [2, 256].');
  }
  if (!Number.isFinite(elevationScale)) {
    throw new TypeError('elevationScale must be finite.');
  }

  const side = segments + 1;
  const positions = new Float32Array(side * side * 3);
  const normals = new Float32Array(side * side * 3);
  const uvs = new Float32Array(side * side * 2);
  const indices = new Uint32Array(segments * segments * 6);
  const direction = new THREE.Vector3();
  let vertex = 0;

  for (let row = 0; row <= segments; row++) {
    const v = row / segments;
    for (let col = 0; col <= segments; col++) {
      const u = col / segments;
      const { longitude, latitude } = tileUvToLonLat(tile, u, v);
      lonLatToUnitDirection(longitude, latitude, direction);
      const elevation = elevationAt(longitude, latitude);
      if (!Number.isFinite(elevation)) {
        throw new Error(`Missing authoritative elevation at ${longitude}, ${latitude}.`);
      }
      const radius = baseRadius + elevation * elevationScale;
      if (!(radius > 0)) throw new RangeError('Terrain radius must remain positive.');
      const offset = vertex * 3;
      positions[offset] = direction.x * radius;
      positions[offset + 1] = direction.y * radius;
      positions[offset + 2] = direction.z * radius;
      normals[offset] = direction.x;
      normals[offset + 1] = direction.y;
      normals[offset + 2] = direction.z;
      uvs[vertex * 2] = u;
      uvs[vertex * 2 + 1] = v;
      vertex++;
    }
  }

  let index = 0;
  for (let row = 0; row < segments; row++) {
    for (let col = 0; col < segments; col++) {
      const a = row * side + col;
      const b = a + 1;
      const c = a + side;
      const d = c + 1;
      // Reverse the south/east parameter winding so faces point outward.
      indices[index++] = a; indices[index++] = c; indices[index++] = b;
      indices[index++] = b; indices[index++] = c; indices[index++] = d;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  geometry.userData.sphericalTile = { ...tile, segments, baseRadius, elevationScale };
  return geometry;
}
