import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const stage = document.getElementById('viewer');
const statusEl = document.getElementById('viewer-status');
const listEl = document.getElementById('product-list');
const infoEl = document.getElementById('product-info');
const autoRotateEl = document.getElementById('auto-rotate');
const resetBtn = document.getElementById('reset-view');

// ---------- Renderer & scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// Soft studio lighting so metal and rubber both look right
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const DEFAULT_POS = new THREE.Vector3(0, 0.8, 3.2);
const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
camera.position.copy(DEFAULT_POS);

// ---------- Controls: drag = rotate 360 degrees, scroll = zoom ----------
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.enableRotate = true;      // manual 360 rotation (horizontal and vertical)
controls.minPolarAngle = 0;        // allow looking from the top...
controls.maxPolarAngle = Math.PI;  // ...and from the bottom
controls.minDistance = 1;
controls.maxDistance = 8;
controls.autoRotate = true;
controls.autoRotateSpeed = 2;

// Everything that belongs to the current model lives here
const modelRoot = new THREE.Group();
scene.add(modelRoot);

const loader = new GLTFLoader();
let products = [];
let currentId = null;

// ---------- Helpers ----------
function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

function resize() {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

// Centre the model on (0,0,0) and scale it so it always fits the view
function fitModel(object) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;

  object.position.sub(center);

  const wrapper = new THREE.Group();
  wrapper.add(object);
  wrapper.scale.setScalar(2 / maxDim);
  return wrapper;
}

function clearModel() {
  modelRoot.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) [].concat(obj.material).forEach((m) => m.dispose());
  });
  modelRoot.clear();
}

function showStatus(text) {
  statusEl.textContent = text;
  statusEl.hidden = !text;
}

function renderInfo(product) {
  const specs = Object.entries(product.specs || {})
    .map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`)
    .join('');
  infoEl.innerHTML = `
    <h2>${escapeHtml(product.name)}</h2>
    <p>${escapeHtml(product.description)}</p>
    <dl>${specs}</dl>`;
}

// ---------- Load a product model ----------
async function loadProduct(product) {
  currentId = product.id;

  listEl.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.id === product.id);
  });
  renderInfo(product);

  clearModel();
  showStatus('Loading 3D model...');

  try {
    const gltf = await loader.loadAsync(product.model);
    if (currentId !== product.id) return; // user already picked another product
    modelRoot.add(fitModel(gltf.scene));
    showStatus('');
  } catch (err) {
    console.error(err);
    showStatus(`3D model not found. Upload the .glb file to: ${product.model}`);
  }
}

// ---------- Setup ----------
async function init() {
  products = await fetch('/data/products.json').then((res) => res.json());

  listEl.innerHTML = products
    .map((p) => `<li><button type="button" data-id="${escapeHtml(p.id)}">${escapeHtml(p.name)}</button></li>`)
    .join('');

  listEl.addEventListener('click', (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    const product = products.find((p) => p.id === btn.dataset.id);
    if (product) loadProduct(product);
  });

  autoRotateEl.checked = controls.autoRotate;
  autoRotateEl.addEventListener('change', () => {
    controls.autoRotate = autoRotateEl.checked;
  });

  resetBtn.addEventListener('click', () => {
    camera.position.copy(DEFAULT_POS);
    controls.target.set(0, 0, 0);
    controls.update();
  });

  window.addEventListener('resize', resize);
  resize();

  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });

  if (products.length) loadProduct(products[0]);
}

init();
