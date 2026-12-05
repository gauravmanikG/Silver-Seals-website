import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ---------- Layout (metres) ----------
const HALF = 8;            // the hall is 16 x 16 m
const WALL_H = 4;
const WALL_T = 0.2;
const DOOR_W = 2.4;
const DOOR_H = 3;
const OPEN_ANGLE = Math.PI * 0.45;  // how far a door swings open
const ROOM_DEPTH = 6;               // depth of each exhibit room behind its door
const ROOM_HALF_W = 3;

// One door per wall. Each door leads to one exhibit (see data/exhibits.json)
const BAY_LAYOUT = [
  { pos: [0, 0, -HALF], rotY: 0 },            // north wall
  { pos: [0, 0, HALF], rotY: Math.PI },       // south wall
  { pos: [HALF, 0, 0], rotY: -Math.PI / 2 },  // east wall
  { pos: [-HALF, 0, 0], rotY: Math.PI / 2 },  // west wall
];

// ---------- DOM ----------
const stage = document.getElementById('gallery');
const titleEl = document.getElementById('exhibit-title');
const hintEl = document.getElementById('gallery-hint');
const backBtn = document.getElementById('back-to-hall');

// ---------- Renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e1116);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.4));

const HALL_POS = new THREE.Vector3(0, 1.6, 3.5);
const HALL_TARGET = new THREE.Vector3(0, 1.5, 0);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
camera.position.copy(HALL_POS);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;
controls.target.copy(HALL_TARGET);

function setLimits(minDist, maxDist, minPolar, maxPolar) {
  controls.minDistance = minDist;
  controls.maxDistance = maxDist;
  controls.minPolarAngle = minPolar;
  controls.maxPolarAngle = maxPolar;
}
setLimits(1, 7, Math.PI * 0.25, Math.PI * 0.5); // hall: look around, stay above the floor

// ---------- Materials ----------
const wallMat = new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.9 });
const roomWallMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.9, side: THREE.DoubleSide });
const roomFloorMat = new THREE.MeshStandardMaterial({ color: 0x8a7560, roughness: 0.7, side: THREE.DoubleSide });
const roomCeilMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 1, side: THREE.DoubleSide });
const doorMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 0.5 });
const handleMat = new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.8, roughness: 0.25 });
const plinthMat = new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.6, roughness: 0.3 });

// ---------- Hall floor and ceiling ----------
const hallFloor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 0.7 }));
hallFloor.rotation.x = -Math.PI / 2;
scene.add(hallFloor);

const hallCeiling = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 1 }));
hallCeiling.rotation.x = Math.PI / 2;
hallCeiling.position.y = WALL_H;
scene.add(hallCeiling);

// ---------- Helpers ----------
const loader = new GLTFLoader();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function addBox(parent, w, h, d, x, y, z, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// Draws a title (and optional text) onto a canvas and returns it as a texture
function makeLabelTexture(title, text = '', width = 1024, height = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');

  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, width, height);

  g.fillStyle = '#1b1f24';
  g.font = 'bold 64px system-ui, sans-serif';
  g.fillText(title, 60, 120);

  if (text) {
    g.font = '36px system-ui, sans-serif';
    g.fillStyle = '#4a525c';
    let line = '';
    let y = 200;
    for (const word of text.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (g.measureText(test).width > width - 120) {
        g.fillText(line, 60, y);
        line = word;
        y += 50;
      } else {
        line = test;
      }
    }
    if (line) g.fillText(line, 60, y);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function fitModel(object, size) {
  const box = new THREE.Box3().setFromObject(object);
  const dims = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(dims.x, dims.y, dims.z) || 1;
  object.position.sub(center);
  const wrapper = new THREE.Group();
  wrapper.add(object);
  wrapper.scale.setScalar(size / maxDim);
  return wrapper;
}

// ---------- Build one bay: wall with a door + an exhibit room behind it ----------
const doors = [];
const doorPanels = [];

function buildBay(index, exhibit, layout) {
  const bay = new THREE.Group();
  bay.position.set(...layout.pos);
  bay.rotation.y = layout.rotY;
  scene.add(bay);

  // Wall lies in the local plane z = 0. The hall is on the +z side, the exhibit room on the -z side.
  const openL = -DOOR_W / 2;
  const openR = DOOR_W / 2;
  addBox(bay, HALF + openL, WALL_H, WALL_T, (-HALF + openL) / 2, WALL_H / 2, 0, wallMat); // left piece
  addBox(bay, HALF - openR, WALL_H, WALL_T, (openR + HALF) / 2, WALL_H / 2, 0, wallMat);  // right piece
  addBox(bay, DOOR_W, WALL_H - DOOR_H, WALL_T, 0, (DOOR_H + WALL_H) / 2, 0, wallMat);     // top piece

  // Exhibit room (five planes: floor, ceiling, two sides, back wall)
  const d = ROOM_DEPTH;
  const w = ROOM_HALF_W * 2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roomFloorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -d / 2);
  bay.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roomCeilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, WALL_H, -d / 2);
  bay.add(ceil);

  const left = new THREE.Mesh(new THREE.PlaneGeometry(d, WALL_H), roomWallMat);
  left.rotation.y = Math.PI / 2;
  left.position.set(-ROOM_HALF_W, WALL_H / 2, -d / 2);
  bay.add(left);

  const right = new THREE.Mesh(new THREE.PlaneGeometry(d, WALL_H), roomWallMat);
  right.rotation.y = -Math.PI / 2;
  right.position.set(ROOM_HALF_W, WALL_H / 2, -d / 2);
  bay.add(right);

  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, WALL_H), roomWallMat);
  back.position.set(0, WALL_H / 2, -d);
  bay.add(back);

  // Light inside the exhibit room
  const roomLight = new THREE.PointLight(0xfff3e0, 25, 0, 2);
  roomLight.position.set(0, WALL_H - 0.5, -d / 2);
  bay.add(roomLight);

  // Pedestal and title panel
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 1, 48), plinthMat);
  pedestal.position.set(0, 0.5, -3.5);
  bay.add(pedestal);

  const title = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.3),
    new THREE.MeshBasicMaterial({ map: makeLabelTexture(exhibit.title, exhibit.text), side: THREE.DoubleSide })
  );
  title.position.set(0, 2.4, -d + 0.05);
  bay.add(title);

  // Optional 3D model on the pedestal (exhibit.model = "/models/xyz.glb")
  if (exhibit.model) {
    loader.loadAsync(exhibit.model).then((gltf) => {
      const model = fitModel(gltf.scene, 1.2);
      model.position.set(0, 1.0 + 0.6, -3.5);
      bay.add(model);
    }).catch(() => console.warn(`Exhibit model not found: ${exhibit.model}`));
  }

  // Sign above the door (hall side)
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 0.39),
    new THREE.MeshBasicMaterial({ map: makeLabelTexture(exhibit.title, '', 1024, 200) })
  );
  sign.position.set(0, DOOR_H + 0.45, WALL_T / 2 + 0.01);
  bay.add(sign);

  // Door: pivots on its left edge (the hinge)
  const pivot = new THREE.Group();
  pivot.position.set(openL, 0, 0);
  bay.add(pivot);

  const panel = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W, DOOR_H, 0.08), doorMat);
  panel.position.set(DOOR_W / 2, DOOR_H / 2, 0);
  panel.userData.doorIndex = index;
  pivot.add(panel);

  const handle = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 16), handleMat);
  handle.position.set(DOOR_W - 0.25, DOOR_H / 2, 0.08);
  pivot.add(handle);

  bay.updateMatrixWorld(true);
  const door = {
    index,
    exhibit,
    pivot,
    targetAngle: 0,
    approachWorld: bay.localToWorld(new THREE.Vector3(0, 1.6, 3.2)),   // in front of the door, in the hall
    doorCenterWorld: bay.localToWorld(new THREE.Vector3(0, 1.5, 0)),   // centre of the doorway
    insideWorld: bay.localToWorld(new THREE.Vector3(0, 1.6, -1.2)),    // just inside the room
    roomTargetWorld: bay.localToWorld(new THREE.Vector3(0, 1.5, -3.5)),// what the camera looks at inside
  };

  doors.push(door);
  doorPanels.push(panel);
}

// ---------- Camera movement ----------
let tween = null;
let activeDoor = null;

function tweenCamera(toPos, toTarget, duration, onDone) {
  // Loose limits while the camera flies, so OrbitControls never fights the animation
  setLimits(0.3, 20, Math.PI * 0.1, Math.PI * 0.9);
  controls.enabled = false;
  tween = {
    t: 0,
    duration,
    fromPos: camera.position.clone(),
    toPos: toPos.clone(),
    fromTarget: controls.target.clone(),
    toTarget: toTarget.clone(),
    onDone,
  };
}

function step(dt) {
  if (tween) {
    tween.t += dt;
    const k = Math.min(tween.t / tween.duration, 1);
    const eased = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    camera.position.lerpVectors(tween.fromPos, tween.toPos, eased);
    controls.target.lerpVectors(tween.fromTarget, tween.toTarget, eased);
    if (k >= 1) {
      const done = tween.onDone;
      tween = null;
      controls.enabled = true;
      if (done) done();
    }
  }

  // Smoothly swing each door toward its target angle
  for (const door of doors) {
    door.pivot.rotation.y += (door.targetAngle - door.pivot.rotation.y) * Math.min(1, dt * 5);
  }
}

// ---------- Open / close doors ----------
function openDoor(door) {
  activeDoor = door;
  titleEl.textContent = door.exhibit.title;
  titleEl.hidden = false;
  backBtn.hidden = false;
  hintEl.textContent = 'Opening door...';

  // 1. Walk up to the door
  tweenCamera(door.approachWorld, door.doorCenterWorld, 1.2, () => {
    // 2. Swing the door open
    door.targetAngle = OPEN_ANGLE;
    setTimeout(() => {
      // 3. Walk inside
      tweenCamera(door.insideWorld, door.roomTargetWorld, 1.6, () => {
        setLimits(0.5, 2.5, Math.PI * 0.25, Math.PI * 0.6);
        hintEl.textContent = 'Drag to look around the room. Press "Back to hall" to leave.';
      });
    }, 900);
  });
}

function returnToHall() {
  if (!activeDoor || tween) return;
  const door = activeDoor;
  hintEl.textContent = 'Leaving the room...';

  // 1. Walk back out through the doorway
  tweenCamera(door.approachWorld, door.doorCenterWorld, 1.4, () => {
    // 2. Close the door
    door.targetAngle = 0;
    setTimeout(() => {
      // 3. Return to the middle of the hall
      tweenCamera(HALL_POS, HALL_TARGET, 1.4, () => {
        setLimits(1, 7, Math.PI * 0.25, Math.PI * 0.5);
        activeDoor = null;
        backBtn.hidden = true;
        titleEl.hidden = true;
        hintEl.textContent = 'Click any door to open it. Drag to look around.';
      });
    }, 900);
  });
}

backBtn.addEventListener('click', returnToHall);

// ---------- Picking (click a door) ----------
function pickDoor(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(doorPanels, false)[0];
  return hit ? doors[hit.object.userData.doorIndex] : null;
}

let pressAt = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  pressAt = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (!pressAt) return;
  const moved = Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y);
  pressAt = null;
  if (moved > 6) return;               // it was a drag, not a click
  if (activeDoor || tween) return;     // one door at a time
  const door = pickDoor(e);
  if (door) openDoor(door);
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (activeDoor) return;
  renderer.domElement.style.cursor = pickDoor(e) ? 'pointer' : '';
});

// ---------- Setup ----------
function resize() {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

async function init() {
  const exhibits = await fetch('/data/exhibits.json').then((res) => res.json());
  exhibits.slice(0, BAY_LAYOUT.length).forEach((exhibit, i) => buildBay(i, exhibit, BAY_LAYOUT[i]));

  hintEl.textContent = 'Click any door to open it. Drag to look around.';
  window.addEventListener('resize', resize);
  resize();

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    step(dt);
    controls.update();
    renderer.render(scene, camera);
  });
}

init();
