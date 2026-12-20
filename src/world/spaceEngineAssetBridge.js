import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const PROTOCOL = 'star-frontier.space-world/1';

export function createSpaceEngineAssetMessage({ assetId, url, bodyId }) {
  if (!assetId || !url || !bodyId) {
    throw new TypeError('Space Engine asset messages require assetId, url and bodyId.');
  }
  return Object.freeze({
    protocol: PROTOCOL,
    source: 'SpaceEngine',
    target: 'WorldEngine',
    kind: 'gltf',
    assetId,
    url,
    bodyId
  });
}

export async function receiveSpaceEngineAsset({ message, earthBody, onStatus = () => {} }) {
  if (message?.protocol !== PROTOCOL ||
      message.source !== 'SpaceEngine' ||
      message.target !== 'WorldEngine' ||
      message.kind !== 'gltf') {
    throw new Error('World Engine rejected an invalid Space Engine asset message.');
  }
  if (!earthBody?._group || earthBody.id !== message.bodyId) {
    throw new Error('World Engine could not resolve the destination planetary body.');
  }

  onStatus({ state: 'received', source: message.source, target: message.target, assetId: message.assetId });
  const loader = new GLTFLoader();
  const gltf = await new Promise((resolve, reject) => {
    loader.load(message.url, resolve, undefined, reject);
  });

  const model = gltf.scene;
  const bounds = new THREE.Box3().setFromObject(model);
  if (bounds.isEmpty()) throw new Error('Verdant World GLB contains no renderable geometry.');

  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const maxDimension = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
    throw new Error('Verdant World GLB has invalid dimensions.');
  }

  // Visual-only test placement near Earth's north-side spawn. The existing
  // Earth DEM remains the sole authority for terrain, altitude and collision.
  const targetDiameter = 900;
  const scale = targetDiameter / maxDimension;
  model.position.sub(center);
  model.scale.setScalar(scale);
  model.position.multiplyScalar(scale);
  model.name = 'verdant-world-test-model';
  model.userData.assetId = message.assetId;
  model.userData.receivedBy = 'WorldEngine';
  model.userData.visualOnly = true;
  model.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
      node.frustumCulled = true;
    }
  });

  const mount = new THREE.Group();
  mount.name = 'world-engine:verdant-world-test';
  mount.userData.transferProtocol = message.protocol;
  mount.userData.sourceSystem = message.source;
  mount.userData.receiverSystem = message.target;
  mount.userData.assetId = message.assetId;
  mount.userData.collisionIntegrated = false;
  mount.position.set(0, earthBody.radius + 1350, 0);
  mount.add(model);
  earthBody._group.add(mount);

  const result = {
    state: 'ready',
    source: message.source,
    target: message.target,
    assetId: message.assetId,
    bodyId: earthBody.id,
    scale,
    sourceDimensions: { x: size.x, y: size.y, z: size.z },
    collisionIntegrated: false,
    object: mount
  };
  onStatus(result);
  return result;
}
