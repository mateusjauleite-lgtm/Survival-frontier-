// EOxCloudless Sentinel-2 2016 XYZ provider.
// Provider contract is deliberately independent from the rendering/LOD system.
export const EOX_SENTINEL_2016 = Object.freeze({
  id: 'eox-sentinel-2-2016',
  maxZoom: 13,
  tileSize: 256,
  urlTemplate: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
  attribution: 'EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)',
  attributionUrl: 'https://cloudless.eox.at/',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/'
});

function validateTile(tile, maxZoom) {
  const { x, y, z } = tile ?? {};
  if (![x, y, z].every(Number.isInteger) || z < 0 || z > maxZoom) {
    throw new RangeError(`XYZ tile requires integer x/y/z with zoom in [0, ${maxZoom}].`);
  }
  const count = 2 ** z;
  if (x < 0 || y < 0 || x >= count || y >= count) {
    throw new RangeError('XYZ tile coordinates are outside the selected zoom level.');
  }
}

export class SphericalTextureProvider {
  constructor({
    source = EOX_SENTINEL_2016,
    fetchImpl = globalThis.fetch,
    createBitmap = globalThis.createImageBitmap,
    imageFactory = () => new Image(),
    urlApi = globalThis.URL
  } = {}) {
    if (!source?.urlTemplate || !Number.isInteger(source.maxZoom)) {
      throw new TypeError('A tile source with urlTemplate and maxZoom is required.');
    }
    if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl must be a function.');
    if (typeof createBitmap !== 'function' && typeof imageFactory !== 'function') {
      throw new TypeError('Either createBitmap or imageFactory must be available.');
    }
    this.source = source;
    this.fetchImpl = fetchImpl;
    this.createBitmap = createBitmap;
    this.imageFactory = imageFactory;
    this.urlApi = urlApi;
  }

  getTileUrl(tile) {
    validateTile(tile, this.source.maxZoom);
    return this.source.urlTemplate
      .replace('{z}', String(tile.z))
      .replace('{x}', String(tile.x))
      .replace('{y}', String(tile.y));
  }

  #decodeImageElement(blob, signal) {
    return new Promise((resolve, reject) => {
      const image = this.imageFactory();
      const objectUrl = this.urlApi.createObjectURL(blob);
      const cleanup = () => {
        signal?.removeEventListener('abort', onAbort);
        image.onload = null;
        image.onerror = null;
        this.urlApi.revokeObjectURL(objectUrl);
      };
      const onAbort = () => {
        cleanup();
        image.src = '';
        reject(Object.assign(new Error('Satellite tile decode was cancelled.'), { name: 'AbortError' }));
      };
      image.onload = () => { cleanup(); resolve(image); };
      image.onerror = () => { cleanup(); reject(new Error('Satellite tile image decode failed.')); };
      signal?.addEventListener('abort', onAbort, { once: true });
      if (signal?.aborted) { onAbort(); return; }
      image.src = objectUrl;
    });
  }

  async loadTile(tile, { signal } = {}) {
    const url = this.getTileUrl(tile);
    const response = await this.fetchImpl(url, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      signal
    });
    if (!response?.ok) {
      throw new Error(`Satellite tile request failed (${response?.status ?? 'network error'}): ${url}`);
    }
    const blob = await response.blob();
    if (signal?.aborted) {
      throw Object.assign(new Error('Satellite tile request was cancelled.'), { name: 'AbortError' });
    }
    const image = this.createBitmap
      ? await this.createBitmap(blob)
      : await this.#decodeImageElement(blob, signal);
    if (signal?.aborted) {
      image?.close?.();
      throw Object.assign(new Error('Satellite tile decode was cancelled.'), { name: 'AbortError' });
    }
    if (!image || image.width < 1 || image.height < 1) {
      image?.close?.();
      throw new Error('Satellite tile decoded to an empty image.');
    }
    return {
      image,
      byteLength: image.width * image.height * 4,
      width: image.width,
      height: image.height,
      url,
      sourceId: this.source.id
    };
  }
}
