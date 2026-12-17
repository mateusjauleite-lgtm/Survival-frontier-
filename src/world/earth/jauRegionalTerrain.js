// Regional Jaú SRTM elevation overlay. This is a bounded data source for the
// existing radial Earth, not a second terrain mesh or collision surface.
export const JAU_REFERENCE = Object.freeze({
  latitude: -22.2964,
  longitude: -48.5570,
  earthRadiusMeters: 6371000
});

export function parseJauRegionalDem(value) {
  if (!value || value.format !== 'star-frontier-srtm-grid-v1' ||
      !Number.isInteger(value.width) || !Number.isInteger(value.height) ||
      value.width < 2 || value.height < 2 ||
      !Number.isFinite(value.west) || !Number.isFinite(value.north) ||
      !Number.isFinite(value.longitudeStep) || value.longitudeStep <= 0 ||
      !Number.isFinite(value.latitudeStep) || value.latitudeStep >= 0 ||
      !Array.isArray(value.values) || value.values.length !== value.width * value.height ||
      !value.values.every(Number.isFinite)) return null;
  return {
    ...value,
    values: Float32Array.from(value.values),
    noDataValue: Number.isFinite(value.noDataValue) ? value.noDataValue : -32768
  };
}

export function sampleJauRegionalElevation(grid, longitude, latitude) {
  if (!grid?.values || !Number.isFinite(longitude) || !Number.isFinite(latitude)) return null;
  const x = (longitude - grid.west) / grid.longitudeStep;
  const y = (grid.north - latitude) / -grid.latitudeStep;
  if (x < 0 || y < 0 || x > grid.width - 1 || y > grid.height - 1) return null;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(grid.width - 1, x0 + 1);
  const y1 = Math.min(grid.height - 1, y0 + 1);
  const tx = x - x0, ty = y - y0;
  const samples = [
    grid.values[y0 * grid.width + x0],
    grid.values[y0 * grid.width + x1],
    grid.values[y1 * grid.width + x0],
    grid.values[y1 * grid.width + x1]
  ];
  const weights = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];
  if (samples.some((v, i) => weights[i] > 0 &&
      (!Number.isFinite(v) || v === grid.noDataValue))) return null;
  return samples.reduce((sum, v, i) => sum + v * weights[i], 0);
}

export function sampleJauRegionalElevationClamped(grid, longitude, latitude) {
  if (!grid) return null;
  const west = grid.west;
  const east = west + (grid.width - 1) * grid.longitudeStep;
  const south = grid.north + (grid.height - 1) * grid.latitudeStep;
  const north = grid.north;
  return sampleJauRegionalElevation(grid,
    Math.max(west, Math.min(east, longitude)),
    Math.max(south, Math.min(north, latitude)));
}

export function sampleJauRegionalElevationAtDirection(patch, direction) {
  if (!patch?.grid || !direction) return null;
  const y = Math.max(-1, Math.min(1, direction.y));
  const latitude = Math.asin(y) * 180 / Math.PI;
  const longitude = Math.atan2(direction.z, -direction.x) * 180 / Math.PI;
  return sampleJauRegionalElevation(patch.grid, longitude, latitude);
}

export function installJauRegionalTerrain(body, dem) {
  const grid = parseJauRegionalDem(dem);
  if (!body || !grid) return false;
  body._jauRegionalTerrain = {
    grid,
    center: { ...JAU_REFERENCE },
    source: grid.source ?? 'NASA/USGS SRTM 3 arc-second'
  };
  body._terrainRevision = (body._terrainRevision ?? 0) + 1;
  body._earthElevationSource = 'NOAA ETOPO 2022 + regional SRTM Jaú';
  return true;
}

export function jauLocalMeters(longitude, latitude) {
  const lat0 = JAU_REFERENCE.latitude * Math.PI / 180;
  const metersPerDegree = Math.PI * JAU_REFERENCE.earthRadiusMeters / 180;
  return {
    east: (longitude - JAU_REFERENCE.longitude) * metersPerDegree * Math.cos(lat0),
    north: (latitude - JAU_REFERENCE.latitude) * metersPerDegree
  };
}

export function jauLocalToGeodetic(eastMeters, northMeters) {
  const lat0 = JAU_REFERENCE.latitude * Math.PI / 180;
  const metersPerDegree = Math.PI * JAU_REFERENCE.earthRadiusMeters / 180;
  return {
    longitude: JAU_REFERENCE.longitude + eastMeters / (metersPerDegree * Math.cos(lat0)),
    latitude: JAU_REFERENCE.latitude + northMeters / metersPerDegree
  };
}
