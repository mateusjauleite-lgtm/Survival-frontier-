import * as THREE from 'three';
import './style.css';

const mount = document.querySelector('#world');
const message = document.querySelector('#message');
const exploreButton = document.querySelector('#explore');

const scene = new THREE.Scene();
scene.background = new THREE.Color('#050b16');

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
camera.position.set(0, 0, 5.4);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
mount.appendChild(renderer.domElement);

scene.add(new THREE.AmbientLight(0x9ab9e8, 1.25));
const sunlight = new THREE.DirectionalLight(0xffffff, 2.3);
sunlight.position.set(4, 2, 5);
scene.add(sunlight);

const earthGroup = new THREE.Group();
scene.add(earthGroup);

function makeEarthTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const ocean = ctx.createLinearGradient(0, 0, 0, 512);
  ocean.addColorStop(0, '#174c78');
  ocean.addColorStop(1, '#061b38');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, 1024, 512);

  const land = '#4e987b';
  const shapes = [
    [[130,90],[190,60],[255,82],[275,130],[245,165],[225,220],[190,250],[165,210],[145,160]],
    [[245,245],[290,260],[310,315],[285,390],[260,450],[235,400],[225,330]],
    [[440,90],[490,65],[550,85],[580,125],[560,165],[520,175],[490,145],[455,155]],
    [[485,175],[540,185],[565,245],[550,320],[515,390],[485,335],[470,255]],
    [[600,100],[675,80],[745,110],[790,160],[760,210],[700,220],[655,185],[615,155]],
    [[730,245],[790,230],[835,270],[820,330],[775,345],[745,305]],
    [[870,350],[920,335],[950,370],[930,410],[890,400]]
  ];
  ctx.fillStyle = land;
  for (const points of shapes) {
    ctx.beginPath();
    points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = '#b9d9e8';
  ctx.lineWidth = 1;
  for (let y = 0; y <= 512; y += 64) {
    ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(1024,y); ctx.stroke();
  }
  for (let x = 0; x <= 1024; x += 64) {
    ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,512); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return new THREE.CanvasTexture(canvas);
}

const earth = new THREE.Mesh(
  new THREE.SphereGeometry(1.45, 48, 40),
  new THREE.MeshPhongMaterial({ map: makeEarthTexture(), shininess: 12 })
);
earthGroup.add(earth);

const atmosphere = new THREE.Mesh(
  new THREE.SphereGeometry(1.51, 40, 32),
  new THREE.MeshBasicMaterial({ color: 0x48aaff, transparent: true, opacity: 0.12, side: THREE.BackSide })
);
earthGroup.add(atmosphere);

const starsGeometry = new THREE.BufferGeometry();
const starPositions = [];
for (let i = 0; i < 900; i++) {
  const radius = 7 + Math.random() * 15;
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(2 * Math.random() - 1);
  starPositions.push(
    radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.sin(phi) * Math.sin(theta),
    radius * Math.cos(phi)
  );
}
starsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
scene.add(new THREE.Points(starsGeometry, new THREE.PointsMaterial({ color: 0xb9d8ff, size: 0.035 })));

let dragging = false;
let previousX = 0;
let previousY = 0;
let targetRotationY = 0.28;
let targetRotationX = 0.12;
const savedRotation = Number(localStorage.getItem('star-frontier-rotation'));
if (Number.isFinite(savedRotation)) targetRotationY = savedRotation;

renderer.domElement.addEventListener('pointerdown', (event) => {
  dragging = true;
  previousX = event.clientX;
  previousY = event.clientY;
  renderer.domElement.setPointerCapture(event.pointerId);
});
renderer.domElement.addEventListener('pointermove', (event) => {
  if (!dragging) return;
  targetRotationY += (event.clientX - previousX) * 0.006;
  targetRotationX = THREE.MathUtils.clamp(targetRotationX + (event.clientY - previousY) * 0.004, -0.55, 0.55);
  previousX = event.clientX;
  previousY = event.clientY;
});
renderer.domElement.addEventListener('pointerup', () => { dragging = false; });
renderer.domElement.addEventListener('pointercancel', () => { dragging = false; });

function resize() {
  const width = Math.max(1, mount.clientWidth);
  const height = Math.max(1, mount.clientHeight);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
const resizeObserver = new ResizeObserver(resize);
resizeObserver.observe(mount);
resize();

let running = true;
document.addEventListener('visibilitychange', () => { running = !document.hidden; });

function animate() {
  requestAnimationFrame(animate);
  if (!running) return;
  if (!dragging) targetRotationY += 0.00045;
  earthGroup.rotation.y += (targetRotationY - earthGroup.rotation.y) * 0.045;
  earthGroup.rotation.x += (targetRotationX - earthGroup.rotation.x) * 0.045;
  renderer.render(scene, camera);
}
animate();

exploreButton.addEventListener('click', () => {
  localStorage.setItem('star-frontier-rotation', String(targetRotationY));
  message.textContent = 'Fundação inicial pronta. O próximo marco será a aproximação da superfície.';
  exploreButton.textContent = 'AMBIENTE INICIALIZADO';
  exploreButton.disabled = true;
});

window.addEventListener('beforeunload', () => {
  localStorage.setItem('star-frontier-rotation', String(targetRotationY));
  resizeObserver.disconnect();
  renderer.dispose();
});
