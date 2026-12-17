import * as THREE from 'three';
import { GLTFLoader } from '../../../lib/examples/jsm/loaders/GLTFLoader.js';
import { installJauRegionalTerrain, jauLocalMeters, jauLocalToGeodetic,
  sampleJauRegionalElevation, sampleJauRegionalElevationClamped, JAU_REFERENCE } from './jauRegionalTerrain.js';
import { terrainRadiusAt } from '../planet.js';

const EARTH_RADIUS_METERS = JAU_REFERENCE.earthRadiusMeters;
const DEM_URL = 'jau-srtm3-dem.json';
const GLB_URL = 'jau-osm-terrain-sample.glb';
const GEOJSON_URL = 'jau-osm-landcover-water.geojson';
const HELPER_MESH_NAMES = new Set(['terrain_envelope', 'cube', 'autozone']);

function geodeticPosition(longitude, latitude, elevationMeters, body, out) {
  const lon = THREE.MathUtils.degToRad(longitude);
  const lat = THREE.MathUtils.degToRad(latitude);
  const cosLat = Math.cos(lat);
  const radius = body.radius + elevationMeters * (body.radius / EARTH_RADIUS_METERS);
  return out.set(-Math.cos(lon) * cosLat, Math.sin(lat), Math.sin(lon) * cosLat)
    .multiplyScalar(radius);
}

function barycentricHeight(x, z, a, b, c) {
  const denominator = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
  if (Math.abs(denominator) < 1e-9) return null;
  const wa = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / denominator;
  const wb = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / denominator;
  const wc = 1 - wa - wb;
  if (wa < -1e-5 || wb < -1e-5 || wc < -1e-5) return null;
  return wa * a.y + wb * b.y + wc * c.y;
}

function createLocalTerrainSampler(geometry) {
  const positions = geometry.getAttribute('position');
  const index = geometry.getIndex();
  if (!positions || !index || index.count < 3) return () => null;
  const triangles = [];
  for (let i = 0; i + 2 < index.count; i += 3) {
    const read = n => {
      const k = index.getX(i + n);
      return { x: positions.getX(k), y: positions.getY(k), z: positions.getZ(k) };
    };
    triangles.push([read(0), read(1), read(2)]);
  }
  return (x, z) => {
    for (const [a, b, c] of triangles) {
      const minX = Math.min(a.x, b.x, c.x), maxX = Math.max(a.x, b.x, c.x);
      const minZ = Math.min(a.z, b.z, c.z), maxZ = Math.max(a.z, b.z, c.z);
      if (x < minX - 1e-4 || x > maxX + 1e-4 || z < minZ - 1e-4 || z > maxZ + 1e-4) continue;
      const y = barycentricHeight(x, z, a, b, c);
      if (Number.isFinite(y)) return y;
    }
    return null;
  };
}

function featurePolygons(feature) {
  const geometry = feature?.geometry;
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

function polygonVertices(rings) {
  const clean = ring => (ring.length > 1 &&
    ring[0][0] === ring[ring.length - 1][0] &&
    ring[0][1] === ring[ring.length - 1][1]) ? ring.slice(0, -1) : ring;
  const outer = clean(rings[0] ?? []);
  const holes = rings.slice(1).map(clean);
  return { outer, holes };
}

function makeOsmSurface(feature, category, body, grid, parent, origin) {
  const material = category === 'water'
    ? new THREE.MeshPhysicalMaterial({
      color: 0x236b91, roughness: 0.2, metalness: 0.0, clearcoat: 0.35,
      clearcoatRoughness: 0.16, transparent: true, opacity: 0.86,
      depthWrite: false, side: THREE.DoubleSide
    })
    : new THREE.MeshStandardMaterial({
      color: 0x477c49, roughness: 0.96, metalness: 0.0, side: THREE.DoubleSide
    });
  let created = 0;
  for (const rings of featurePolygons(feature)) {
    const { outer, holes } = polygonVertices(rings);
    if (outer.length < 3) continue;
    const toLocal = ([lon, lat]) => {
      const local = jauLocalMeters(lon, lat);
      return new THREE.Vector2(local.east, local.north);
    };
    const contour = outer.map(toLocal);
    const holeVectors = holes.map(ring => ring.map(toLocal));
    const triangles = THREE.ShapeUtils.triangulateShape(contour, holeVectors);
    if (!triangles.length) continue;
    const coordinates = [...outer, ...holes.flat()];
    const positions = new Float32Array(coordinates.length * 3);
    const direction = new THREE.Vector3();
    let valid = true;
    for (let i = 0; i < coordinates.length; i++) {
      const [lon, lat] = coordinates[i];
      const ground = sampleJauRegionalElevation(grid, lon, lat);
      if (!Number.isFinite(ground)) { valid = false; break; }
      geodeticPosition(lon, lat, ground + (category === 'water' ? 0.12 : 0.06),
        body, direction);
      positions.set([direction.x - origin.x, direction.y - origin.y, direction.z - origin.z], i * 3);
    }
    if (!valid) continue;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(triangles.flat());
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `jau-osm-${category}:${feature.properties?.osm_id ?? created}`;
    mesh.userData.osmId = feature.properties?.osm_id ?? null;
    mesh.userData.osmCategory = category;
    mesh.receiveShadow = true;
    parent.add(mesh);
    created++;
  }
  return created;
}

function makeWaterway(feature, body, grid, parent, origin) {
  const geometry = feature?.geometry;
  if (!geometry) return 0;
  const lines = geometry.type === 'LineString' ? [geometry.coordinates]
    : geometry.type === 'MultiLineString' ? geometry.coordinates : [];
  let created = 0;
  for (const line of lines) {
    if (line.length < 2) continue;
    const points = [];
    for (const [lon, lat] of line) {
      const ground = sampleJauRegionalElevation(grid, lon, lat);
      if (!Number.isFinite(ground)) continue;
      points.push(geodeticPosition(lon, lat, ground + 0.14, body, new THREE.Vector3()).sub(origin));
    }
    if (points.length < 2) continue;
    const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ color: 0x4b9bc0, transparent: true, opacity: 0.9 });
    const mesh = new THREE.Line(lineGeometry, material);
    mesh.name = `jau-osm-waterway:${feature.properties?.osm_id ?? created}`;
    mesh.userData.osmId = feature.properties?.osm_id ?? null;
    parent.add(mesh);
    created++;
  }
  return created;
}

function buildingHeightMeters(tags = {}) {
  const explicit = Number.parseFloat(String(tags.height ?? '').replace(',', '.'));
  if (Number.isFinite(explicit) && explicit > 0) return Math.min(150, explicit);
  const levels = Number.parseFloat(String(tags['building:levels'] ?? '').replace(',', '.'));
  if (Number.isFinite(levels) && levels > 0) return Math.min(150, levels * 3);
  return 8;
}

function createBuildingColliders(features, body, zone) {
  if (!zone?._dirV) return 0;
  const zoneLatitude = Math.asin(THREE.MathUtils.clamp(zone._dirV.y, -1, 1)) * 180 / Math.PI;
  const zoneLongitude = Math.atan2(zone._dirV.z, -zone._dirV.x) * 180 / Math.PI;
  const zoneLocal = jauLocalMeters(zoneLongitude, zoneLatitude);
  const scale = body.radius / EARTH_RADIUS_METERS;
  const colliders = [];
  let maxColliderReachMeters = 0;
  for (const feature of features) {
    if (feature.properties?.category !== 'building') continue;
    for (const rings of featurePolygons(feature)) {
      const points = rings.flat();
      if (points.length < 3) continue;
      const lons = points.map(p => p[0]), lats = points.map(p => p[1]);
      const minLon = Math.min(...lons), maxLon = Math.max(...lons);
      const minLat = Math.min(...lats), maxLat = Math.max(...lats);
      const centerLon = (minLon + maxLon) / 2, centerLat = (minLat + maxLat) / 2;
      const local = jauLocalMeters(centerLon, centerLat);
      const metersPerDegree = Math.PI * EARTH_RADIUS_METERS / 180;
      const halfEast = Math.max(0.75, (maxLon - minLon) * metersPerDegree *
        Math.cos(centerLat * Math.PI / 180) / 2);
      const halfNorth = Math.max(0.75, (maxLat - minLat) * metersPerDegree / 2);
      const east = (local.east - zoneLocal.east) * scale;
      const north = (local.north - zoneLocal.north) * scale;
      const scaledHalfEast = halfEast * scale;
      const scaledHalfNorth = halfNorth * scale;
      maxColliderReachMeters = Math.max(maxColliderReachMeters,
        Math.hypot(east, north) + Math.hypot(scaledHalfEast, scaledHalfNorth));
      colliders.push({
        kind: 'box',
        east,
        north,
        halfEast: scaledHalfEast,
        halfNorth: scaledHalfNorth,
        height: buildingHeightMeters(feature.properties) * scale,
        source: 'osm-building-footprint',
        osmId: feature.properties?.osm_id ?? null
      });
    }
  }
  zone._extraColliders = (zone._extraColliders ?? []).filter(c => c.source !== 'osm-building-footprint')
    .concat(colliders);
  zone._extraColliderAngularRadius = maxColliderReachMeters / body.radius;
  return colliders.length;
}

function addGeoreferencedGltf(gltf, body, parent, grid, origin) {
  gltf.scene.updateMatrixWorld(true);
  let terrainSource = null;
  gltf.scene.traverse(node => {
    if (node.isMesh && String(node.name ?? '').toLowerCase() === 'terrain') terrainSource = node;
  });
  if (!terrainSource) throw new Error('Jaú GLB does not contain the expected Terrain mesh');
  const terrainGeometry = terrainSource.geometry.clone();
  terrainGeometry.applyMatrix4(terrainSource.matrixWorld);
  const localTerrainHeightAt = createLocalTerrainSampler(terrainGeometry);
  let renderedMeshes = 0;

  gltf.scene.traverse(source => {
    const sourceName = String(source.name ?? 'unnamed').toLowerCase();
    if (!source.isMesh || HELPER_MESH_NAMES.has(sourceName) || sourceName === 'terrain') return;
    const geometry = source.geometry.clone();
    geometry.applyMatrix4(source.matrixWorld);
    const positions = geometry.getAttribute('position');
    const point = new THREE.Vector3();
    for (let i = 0; i < positions.count; i++) {
      const east = positions.getX(i);
      const localHeight = positions.getY(i);
      const south = positions.getZ(i);
      const geo = jauLocalToGeodetic(east, -south);
      const ground = sampleJauRegionalElevation(grid, geo.longitude, geo.latitude) ??
        sampleJauRegionalElevationClamped(grid, geo.longitude, geo.latitude);
      if (!Number.isFinite(ground)) continue;
      const localGround = localTerrainHeightAt(east, south);
      const aboveGround = Number.isFinite(localGround) ? localHeight - localGround : 0;
      geodeticPosition(geo.longitude, geo.latitude, ground + aboveGround, body, point);
      positions.setXYZ(i, point.x - origin.x, point.y - origin.y, point.z - origin.z);
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const materials = Array.isArray(source.material)
      ? source.material.map(material => material.clone())
      : source.material.clone();
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.name = `jau-osm:${source.name || 'unnamed'}`;
    mesh.userData.source = 'Blender-OSM / OpenStreetMap';
    mesh.userData.osmFeatureName = source.name || null;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    renderedMeshes++;
  });
  terrainGeometry.dispose();
  return renderedMeshes;
}

function refreshEarthBaseMesh(body) {
  const mesh = body._earthDemRuntime?.bodyMesh;
  const positions = mesh?.geometry?.getAttribute('position');
  if (!positions) return false;
  const direction = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    direction.fromBufferAttribute(positions, i).normalize();
    const radius = terrainRadiusAt(body, direction);
    positions.setXYZ(i, direction.x * radius, direction.y * radius, direction.z * radius);
  }
  positions.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
  return true;
}

export async function loadJauRegionalWorld({
  body,
  parent = body?._group,
  baseUrl = null,
  fetchImpl = globalThis.fetch,
  onStatus = null
} = {}) {
  const report = state => { try { onStatus?.(state); } catch {} };
  if (!body?._centerV || !parent?.add || typeof fetchImpl !== 'function') {
    return { status: 'unavailable', reason: 'missing-body-parent-or-fetch' };
  }
  const root = baseUrl ?? new URL('earth/jau/', globalThis.document?.baseURI ?? 'http://localhost/').href;
  const url = name => new URL(name, root).href;
  let regionalRoot = null;
  try {
    report({ state: 'loading-dem' });
    const demResponse = await fetchImpl(url(DEM_URL));
    if (!demResponse?.ok) throw new Error(`Jaú DEM HTTP ${demResponse?.status ?? 'unavailable'}`);
    const dem = await demResponse.json();
    if (!installJauRegionalTerrain(body, dem)) throw new Error('Jaú SRTM DEM validation failed');
    const grid = body._jauRegionalTerrain.grid;
    const spawnZone = body.landingZones.find(zone => zone.id === body.spawn?.zoneId);
    if (spawnZone?._dirV) {
      const spawnLatitude = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(spawnZone._dirV.y, -1, 1)));
      const spawnLongitude = THREE.MathUtils.radToDeg(Math.atan2(spawnZone._dirV.z, -spawnZone._dirV.x));
      const spawnGround = sampleJauRegionalElevation(grid, spawnLongitude, spawnLatitude);
      if (Number.isFinite(spawnGround)) spawnZone._flatHeight = spawnGround;
    }
    refreshEarthBaseMesh(body);

    report({ state: 'loading-osm' });
    const [geoResponse, gltf] = await Promise.all([
      fetchImpl(url(GEOJSON_URL)),
      new GLTFLoader().loadAsync(url(GLB_URL))
    ]);
    if (!geoResponse?.ok) throw new Error(`Jaú OSM GeoJSON HTTP ${geoResponse?.status ?? 'unavailable'}`);
    const geojson = await geoResponse.json();
    if (geojson?.type !== 'FeatureCollection' || !Array.isArray(geojson.features)) {
      throw new Error('Jaú OSM GeoJSON is invalid');
    }

    // Rebase the complete Jaú city patch at its own geodetic origin. Its
    // vertices stay in metre-scale local coordinates instead of being stored
    // as ~6.37-million-metre float32 positions on the planetary shell.
    const regionalOrigin = geodeticPosition(
      JAU_REFERENCE.longitude, JAU_REFERENCE.latitude, 0, body, new THREE.Vector3()
    );
    regionalRoot = new THREE.Group();
    regionalRoot.name = 'earth:jau-regional-local-frame';
    regionalRoot.position.copy(regionalOrigin);
    regionalRoot.userData.geographicOrigin = { ...JAU_REFERENCE };
    parent.add(regionalRoot);

    const renderedMeshes = addGeoreferencedGltf(gltf, body, regionalRoot, grid, regionalOrigin);
    let greenPolygons = 0, waterPolygons = 0, waterways = 0;
    for (const feature of geojson.features) {
      const category = feature.properties?.category;
      if (category === 'green') greenPolygons += makeOsmSurface(feature, 'green', body, grid, regionalRoot, regionalOrigin);
      else if (category === 'water') waterPolygons += makeOsmSurface(feature, 'water', body, grid, regionalRoot, regionalOrigin);
      else if (category === 'waterway') waterways += makeWaterway(feature, body, grid, regionalRoot, regionalOrigin);
    }
    const zone = body.landingZones.find(z => z.id === body.spawn?.zoneId);
    const buildingColliders = createBuildingColliders(geojson.features, body, zone);
    body._jauRegionalRoot = regionalRoot;
    body._jauRegionalRuntime = {
      state: 'ready',
      source: 'Blender-OSM + OSM + SRTM3',
      osmFeatureCount: geojson.features.length,
      renderedMeshes,
      greenPolygons,
      waterPolygons,
      waterways,
      buildingColliders,
      demWidth: grid.width,
      demHeight: grid.height
    };
    report({ state: 'ready', ...body._jauRegionalRuntime });
    console.info('[Earth] Jaú regional OSM scene and SRTM terrain are attached to the existing spherical world.',
      body._jauRegionalRuntime);
    return body._jauRegionalRuntime;
  } catch (error) {
    if (regionalRoot) parent.remove(regionalRoot);
    body._jauRegionalRoot = null;
    body._jauRegionalRuntime = { state: 'failed', message: error?.message ?? String(error) };
    report(body._jauRegionalRuntime);
    console.warn('[Earth] Jaú regional data unavailable; keeping the global Earth surface.', error);
    return body._jauRegionalRuntime;
  }
}
