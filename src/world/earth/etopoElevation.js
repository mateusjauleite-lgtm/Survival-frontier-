const MAGIC = 'ETOPO22\\0';
const HEADER_BYTES = 56;
const DATA_PATH = 'earth/data/etopo2022-global-0.25deg.bin';

export function parseEtopo2022Grid(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < HEADER_BYTES) return null;
  const view = new DataView(buffer);
  const magic = Array.from(new Uint8Array(buffer, 0, 8), value => String.fromCharCode(value)).join('');
  if (magic !== MAGIC) return null;
  const width = view.getUint32(8, true), height = view.getUint32(12, true);
  const west = view.getFloat64(16, true), east = view.getFloat64(24, true);
  const south = view.getFloat64(32, true), north = view.getFloat64(40, true);
  const noDataValue = view.getInt16(48, true), dataType = view.getUint16(50, true);
  const headerBytes = view.getUint32(52, true), count = width * height;
  if (width < 2 || height < 2 || !Number.isSafeInteger(count) || dataType !== 1 ||
      headerBytes !== HEADER_BYTES || buffer.byteLength !== headerBytes + count * 2 ||
      !(east > west) || !(north > south)) return null;
  const values = new Float32Array(count);
  for (let i = 0; i < count; i++) values[i] = view.getInt16(headerBytes + i * 2, true);
  return { width, height, west, east, south, north, noDataValue, values,
    wrapLongitude: true, longitudePeriod: 360, units: 'meters',
    source: 'NOAA ETOPO 2022', attribution: 'NOAA NCEI ETOPO 2022, DOI: 10.25921/fd45-gt74' };
}

export function sampleEtopoElevation(grid, longitudeDeg, latitudeDeg) {
  if (!grid?.values || !(grid.values instanceof Float32Array) ||
      !Number.isInteger(grid.width) || !Number.isInteger(grid.height) ||
      grid.width < 2 || grid.height < 2 || grid.values.length < grid.width * grid.height ||
      ![longitudeDeg, latitudeDeg].every(Number.isFinite)) return null;
  const west = grid.west ?? -180, east = grid.east ?? 180;
  const south = grid.south ?? -90, north = grid.north ?? 90;
  if (!(east > west) || !(north > south)) return null;
  const period = grid.longitudePeriod ?? 360;
  const offset = ((longitudeDeg - west) % period + period) % period;
  const u = offset / (period / grid.width), baseX = Math.floor(u);
  const x0 = baseX % grid.width, x1 = (x0 + 1) % grid.width, tx = u - baseX;
  const v = Math.max(0, Math.min(1, (north - latitudeDeg) / (north - south))) * (grid.height - 1);
  const y0 = Math.floor(v), y1 = Math.min(grid.height - 1, y0 + 1), ty = v - y0;
  const values = [
    grid.values[y0 * grid.width + x0], grid.values[y0 * grid.width + x1],
    grid.values[y1 * grid.width + x0], grid.values[y1 * grid.width + x1]
  ];
  const weights = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];
  if (values.some((value, i) => weights[i] > 0 &&
      (!Number.isFinite(value) || value === grid.noDataValue))) return null;
  return values.reduce((sum, value, i) => sum + value * weights[i], 0);
}

export async function loadEtopo2022GlobalGrid({ fetchImpl = globalThis.fetch, url = null, onStatus = null } = {}) {
  const report = state => { try { onStatus?.(state); } catch {} };
  if (typeof fetchImpl !== 'function') { report({ state: 'unavailable' }); return null; }
  const base = import.meta.env?.BASE_URL ?? './';
  const assetUrl = url ?? new URL(`${base}${DATA_PATH}`,
    globalThis.location?.href ?? 'http://localhost/').href;
  report({ state: 'loading', url: assetUrl });
  try {
    const response = await fetchImpl(assetUrl);
    if (!response?.ok) { report({ state: 'missing', httpStatus: response?.status ?? null }); return null; }
    const grid = parseEtopo2022Grid(await response.arrayBuffer());
    if (!grid) { report({ state: 'invalid' }); return null; }
    report({ state: 'ready', width: grid.width, height: grid.height, source: grid.source });
    return grid;
  } catch (error) {
    report({ state: 'error', message: error instanceof Error ? error.message : String(error) });
    return null;
  }
}
