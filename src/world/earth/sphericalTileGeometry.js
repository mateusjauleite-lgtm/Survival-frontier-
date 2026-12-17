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
  elevationScale = 1,
  skirtDepth = 0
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
  if (!Number.isFinite(skirtDepth) || skirtDepth < 0) {
    throw new RangeError('skirtDepth must be finite and non-negative.');
  }

  const side = segments + 1;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const direction = new THREE.Vector3();
  const centerDirection = new THREE.Vector3();
  const tileCenter = tileUvToLonLat(tile, 0.5, 0.5);
  lonLatToUnitDirection(tileCenter.longitude, tileCenter.latitude, centerDirection);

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
      positions.push(direction.x * radius, direction.y * radius, direction.z * radius);
      normals.push(direction.x, direction.y, direction.z);
      uvs.push(u, v);
    }
  }

  for (let row = 0; row < segments; row++) {
    for (let col = 0; col < segments; col++) {
      const a = row * side + col;
      const b = a + 1;
      const c = a + side;
      const d = c + 1;
      // Reverse the south/east parameter winding so faces point outward.
      indices.push(a, c, b, b, c, d);
    }
  }

  // A narrow radial skirt hides sub-pixel cracks against neighboring tiles
  // whose edge samples differ because their LOD/segment counts differ.
  // It is visual coverage only: the authoritative terrain/collision sampler
  // remains unchanged. Keep it opt-in until the runtime selects a safe depth.
  if (skirtDepth > 0) {
    const perimeter = [];
    for (let col = 0; col <= segments; col++) perimeter.push(col);
    for (let row = 1; row <= segments; row++) perimeter.push(row * side + segments);
    for (let col = segments - 1; col >= 0; col--) perimeter.push(segments * side + col);
    for (let row = segments - 1; row > 0; row--) perimeter.push(row * side);

    const skirtStart = positions.length / 3;
    for (const topIndex of perimeter) {
      const offset = topIndex * 3;
      const radial = new THREE.Vector3(positions[offset], positions[offset + 1], positions[offset + 2]).normalize();
      const lowerRadius = Math.max(0.001, Math.hypot(
        positions[offset], positions[offset + 1], positions[offset + 2]
      ) - skirtDepth);
      positions.push(radial.x * lowerRadius, radial.y * lowerRadius, radial.z * lowerRadius);
      const outward = radial.clone().addScaledVector(centerDirection, -radial.dot(centerDirection)).normalize();
      normals.push(outward.x, outward.y, outward.z);
      uvs.push(uvs[topIndex * 2], uvs[topIndex * 2 + 1]);
    }

    for (let edge = 0; edge < perimeter.length; edge++) {
      const next = (edge + 1) % perimeter.length;
      const topA = perimeter[edge];
      const topB = perimeter[next];
      const bottomA = skirtStart + edge;
      const bottomB = skirtStart + next;
      const triangles = [[topA, bottomA, topB], [topB, bottomA, bottomB]];
      for (const triangle of triangles) {
        const points = triangle.map((vertexIndex) => new THREE.Vector3(
          positions[vertexIndex * 3],
          positions[vertexIndex * 3 + 1],
          positions[vertexIndex * 3 + 2]
        ));
        const face = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0]));
        const midpoint = points[0].clone().add(points[1]).add(points[2]).normalize();
        const outward = midpoint.addScaledVector(centerDirection, -midpoint.dot(centerDirection));
        if (face.dot(outward) >= 0) indices.push(...triangle);
        else indices.push(triangle[0], triangle[2], triangle[1]);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.userData.sphericalTile = { ...tile, segments, baseRadius, elevationScale, skirtDepth };
  return geometry;
}
