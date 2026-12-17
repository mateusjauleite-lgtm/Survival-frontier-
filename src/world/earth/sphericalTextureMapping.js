// Maps Web-Mercator XYZ imagery directly onto the existing equirectangular
// UVs of SphereGeometry. No tile mesh or alternate terrain surface is created.
export const SATELLITE_TILE_LIMIT = 24;
export const SATELLITE_TILE_SIZE = 256;
export const SATELLITE_ATLAS_COLUMNS = 6;
export const SATELLITE_ATLAS_ROWS = 4;
export const SATELLITE_ATLAS_GUTTER = 1;
export const SATELLITE_ATLAS_SLOT_SIZE = SATELLITE_TILE_SIZE + SATELLITE_ATLAS_GUTTER * 2;
export const SATELLITE_ATLAS_WIDTH = SATELLITE_ATLAS_COLUMNS * SATELLITE_ATLAS_SLOT_SIZE;
export const SATELLITE_ATLAS_HEIGHT = SATELLITE_ATLAS_ROWS * SATELLITE_ATLAS_SLOT_SIZE;
export const MERCATOR_MAX_LATITUDE = 85.0511287798066;

export function equirectangularUvToMercatorTile(u, v, zoom) {
  if (![u, v, zoom].every(Number.isFinite) || zoom < 0 || zoom > 30) {
    throw new RangeError('UV and zoom must be finite; zoom must be in [0, 30].');
  }
  const n = 2 ** zoom;
  const wrappedU = ((u % 1) + 1) % 1;
  const xyzU = (wrappedU + 0.5) % 1;
  const latitude = Math.max(-MERCATOR_MAX_LATITUDE, Math.min(
    MERCATOR_MAX_LATITUDE, (0.5 - v) * 180
  ));
  const radians = latitude * Math.PI / 180;
  const mercatorV = (1 - Math.asinh(Math.tan(radians)) / Math.PI) * 0.5;
  const tx = xyzU * n;
  const ty = Math.min(0.999999999, Math.max(0, mercatorV)) * n;
  return {
    x: Math.floor(tx),
    y: Math.floor(ty),
    u: tx - Math.floor(tx),
    v: ty - Math.floor(ty)
  };
}

export function satelliteAtlasSlotOrigin(slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= SATELLITE_TILE_LIMIT) {
    throw new RangeError('Satellite atlas slot is outside the configured atlas.');
  }
  return {
    x: (slot % SATELLITE_ATLAS_COLUMNS) * SATELLITE_ATLAS_SLOT_SIZE,
    y: Math.floor(slot / SATELLITE_ATLAS_COLUMNS) * SATELLITE_ATLAS_SLOT_SIZE
  };
}

export function drawSatelliteTile(context, image, slot) {
  if (!context || !image) throw new TypeError('A 2D context and decoded tile image are required.');
  const { x, y } = satelliteAtlasSlotOrigin(slot);
  const g = SATELLITE_ATLAS_GUTTER;
  const s = SATELLITE_TILE_SIZE;
  const d = SATELLITE_ATLAS_SLOT_SIZE;
  context.clearRect(x, y, d, d);
  context.drawImage(image, 0, 0, image.width, image.height, x + g, y + g, s, s);
  // Duplicate edge texels into a one-pixel gutter to prevent atlas bleed.
  context.drawImage(image, 0, 0, 1, image.height, x, y + g, g, s);
  context.drawImage(image, image.width - 1, 0, 1, image.height, x + g + s, y + g, g, s);
  context.drawImage(image, 0, 0, image.width, 1, x + g, y, s, g);
  context.drawImage(image, 0, image.height - 1, image.width, 1, x + g, y + g + s, s, g);
  context.drawImage(image, 0, 0, 1, 1, x, y, g, g);
  context.drawImage(image, image.width - 1, 0, 1, 1, x + g + s, y, g, g);
  context.drawImage(image, 0, image.height - 1, 1, 1, x, y + g + s, g, g);
  context.drawImage(image, image.width - 1, image.height - 1, 1, 1, x + g + s, y + g + s, g, g);
}

export function clearSatelliteTile(context, slot) {
  const { x, y } = satelliteAtlasSlotOrigin(slot);
  context.clearRect(x, y, SATELLITE_ATLAS_SLOT_SIZE, SATELLITE_ATLAS_SLOT_SIZE);
}

export function installSatelliteTextureShader(material, atlasTexture, tileUniforms, tileCountUniform) {
  if (!material || !atlasTexture || !tileUniforms || !tileCountUniform) {
    throw new TypeError('Material, atlas texture and tile uniforms are required.');
  }
  const previousCompile = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey;
  material.defines = { ...(material.defines ?? {}), USE_UV: '' };
  material.onBeforeCompile = function(shader, renderer) {
    previousCompile?.call(this, shader, renderer);
    shader.uniforms.uSatelliteAtlas = { value: atlasTexture };
    shader.uniforms.uSatelliteTiles = { value: tileUniforms };
    shader.uniforms.uSatelliteTileCount = tileCountUniform;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
uniform sampler2D uSatelliteAtlas;
uniform vec4 uSatelliteTiles[${SATELLITE_TILE_LIMIT}];
uniform float uSatelliteTileCount;`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
{
  float satLatitude = clamp((0.5 - vUv.y) * 3.141592653589793, -1.48442223, 1.48442223);
  float satLatitudeDegrees = (0.5 - vUv.y) * 180.0;
  float satMercatorV = clamp((1.0 - log(tan(satLatitude) + 1.0 / cos(satLatitude)) / 3.141592653589793) * 0.5, 0.0, 0.99999994);
  float satLongitudeU = fract(vUv.x + 0.5);
  if (abs(satLatitudeDegrees) <= 85.05112878) {
  for (int satIndex = 0; satIndex < ${SATELLITE_TILE_LIMIT}; satIndex++) {
    if (float(satIndex) >= uSatelliteTileCount) break;
    vec4 satTile = uSatelliteTiles[satIndex];
    float satScale = exp2(satTile.z);
    vec2 satCoord = vec2(satLongitudeU, satMercatorV) * satScale;
    if (floor(satCoord.x) == satTile.x && floor(satCoord.y) == satTile.y) {
      vec2 satLocal = fract(satCoord);
      float satSlotX = mod(satTile.w, ${SATELLITE_ATLAS_COLUMNS}.0);
      float satSlotY = floor(satTile.w / ${SATELLITE_ATLAS_COLUMNS}.0);
      vec2 satPixel = vec2(
        satSlotX * ${SATELLITE_ATLAS_SLOT_SIZE}.0 + 1.5,
        satSlotY * ${SATELLITE_ATLAS_SLOT_SIZE}.0 + 1.5
      ) + satLocal * 255.0;
      vec2 satUv = satPixel / vec2(${SATELLITE_ATLAS_WIDTH}.0, ${SATELLITE_ATLAS_HEIGHT}.0);
      vec4 satColor = texture2D(uSatelliteAtlas, satUv);
      diffuseColor.rgb = mix(diffuseColor.rgb, satColor.rgb, satColor.a);
      break;
    }
  }
}`
    );
  };
  material.customProgramCacheKey = function() {
    return `${previousKey?.call(this) ?? ''}|spherical-eox-satellite-v1`;
  };
  material.needsUpdate = true;
  return { previousCompile, previousKey };
}
