// Spherical tile projection utilities for the Earth geospatial adapter.
//
// This module deliberately contains no TileMap or renderer. three-tile's
// TileMap builds a projected map surface; these functions convert its
// Web-Mercator tile coordinates into the existing geocentric sphere frame.
// A later tile loader can therefore provide tile data without adding a
// competing planar ground mesh.
//
// Coordinate convention matches Three.js SphereGeometry in planet.js:
// longitude 0 points toward -X, +90 degrees toward +Z, latitude +90 toward +Y.

export const WEB_MERCATOR_MAX_LATITUDE = 85.0511287798066;

function assertTile(tile) {
  const { x, y, z } = tile ?? {};
  if (![x, y, z].every(Number.isInteger) || z < 0 || z > 30) {
    throw new RangeError('Tile coordinates require integer x, y and zoom z in [0, 30].');
  }
  const count = 2 ** z;
  if (x < 0 || y < 0 || x >= count || y >= count) {
    throw new RangeError('Tile x/y are outside the selected zoom level.');
  }
  return count;
}

export function webMercatorToLonLat(x, y, zoom) {
  if (![x, y, zoom].every(Number.isFinite) || zoom < 0 || zoom > 30) {
    throw new RangeError('Web-Mercator coordinates and zoom must be finite; zoom must be in [0, 30].');
  }
  const n = 2 ** zoom;
  const longitude = (x / n) * 360 - 180;
  const latitude = Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
  return { longitude, latitude };
}

export function tileUvToLonLat(tile, u, v) {
  const count = assertTile(tile);
  if (![u, v].every(Number.isFinite)) {
    throw new TypeError('Tile UV coordinates must be finite.');
  }
  return webMercatorToLonLat(tile.x + u, tile.y + v, tile.z);
}

export function tileGeographicBounds(tile) {
  const count = assertTile(tile);
  const northWest = webMercatorToLonLat(tile.x, tile.y, tile.z);
  const southEast = webMercatorToLonLat(tile.x + 1, tile.y + 1, tile.z);
  return {
    west: northWest.longitude,
    east: southEast.longitude,
    north: Math.min(WEB_MERCATOR_MAX_LATITUDE, northWest.latitude),
    south: Math.max(-WEB_MERCATOR_MAX_LATITUDE, southEast.latitude),
    tileCountAtZoom: count
  };
}

export function lonLatToUnitDirection(longitudeDeg, latitudeDeg, out = null) {
  if (![longitudeDeg, latitudeDeg].every(Number.isFinite) ||
      latitudeDeg < -90 || latitudeDeg > 90) {
    throw new RangeError('Longitude and latitude must be finite; latitude must be in [-90, 90].');
  }
  const longitude = longitudeDeg * Math.PI / 180;
  const latitude = latitudeDeg * Math.PI / 180;
  const cosLatitude = Math.cos(latitude);
  const x = -Math.cos(longitude) * cosLatitude;
  const y = Math.sin(latitude);
  const z = Math.sin(longitude) * cosLatitude;
  if (out) return out.set(x, y, z).normalize();
  const length = Math.hypot(x, y, z);
  return { x: x / length, y: y / length, z: z / length };
}

export function tileUvToUnitDirection(tile, u, v, out = null) {
  const { longitude, latitude } = tileUvToLonLat(tile, u, v);
  return lonLatToUnitDirection(longitude, latitude, out);
}
