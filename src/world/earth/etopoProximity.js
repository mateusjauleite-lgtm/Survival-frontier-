export const EARTH_DEM_ACTIVATION_ALTITUDE = 9000;
export const EARTH_DEM_RELEASE_ALTITUDE = 12000;

export function isEarthDemActivationAltitude(altitude) {
  return Number.isFinite(altitude) && altitude <= EARTH_DEM_ACTIVATION_ALTITUDE;
}

export function isEarthDemReleaseAltitude(altitude) {
  return Number.isFinite(altitude) && altitude >= EARTH_DEM_RELEASE_ALTITUDE;
}
