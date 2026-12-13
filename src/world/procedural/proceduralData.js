export function isValidProceduralSphere(data) {
  if (!data || data.shape !== 'cube-sphere') return false;
  if (!Number.isInteger(data.faceSize) || data.faceSize < 2 || data.faceSize % 2 !== 0) return false;
  if (!(data.elevation instanceof Float32Array)) return false;
  return data.elevation.length === 6 * data.faceSize * data.faceSize &&
    Number.isFinite(data.radiusM) && data.radiusM > 0;
}
