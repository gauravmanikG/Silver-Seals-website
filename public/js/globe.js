// About page: 3D globe showing exports from India.
// The country list (and coordinates) lives in about.html: add or remove <li> items there.
import * as THREE from 'three';

const stage = document.getElementById('globe');
const label = document.getElementById('globe-label');
const homeLabel = document.getElementById('globe-home');
const items = [...document.querySelectorAll('.export-list li[data-lat]')];
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const TEXTURES = 'https://unpkg.com/three-globe@2.31.0/example/img/'; // NASA Blue Marble imagery
const INDIA = { lat: 22, lon: 79 };
const STEP_SECONDS = 3.2; // time spent on each destination

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const rad = THREE.MathUtils.degToRad;

function toVector(lat, lon, r = 1) {
  const phi = rad(90 - lat);
  const theta = rad(lon + 180);
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta)
  );
}

function init() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  stage.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);

  // Light comes from the viewer's side, so the part we look at is always lit
  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-2, 1.5, 3);
  scene.add(sun);

  const globe = new THREE.Group();
  scene.add(globe);

  const loader = new THREE.TextureLoader();
  const earthMat = new THREE.MeshPhongMaterial({ color: 0x1b3550, shininess: 6 });
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(1, 96, 96), earthMat));
  loader.load(TEXTURES + 'earth-blue-marble.jpg', (map) => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    earthMat.map = map;
    earthMat.color.set(0xffffff);
    earthMat.needsUpdate = true;
  });
  loader.load(TEXTURES + 'earth-topology.png', (bump) => {
    earthMat.bumpMap = bump;
    earthMat.bumpScale = 4;
    earthMat.needsUpdate = true;
  });

  // Soft blue atmosphere around the planet
  scene.add(new THREE.Mesh(
    new THREE.SphereGeometry(1.16, 64, 64),
    new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 n; void main(){ n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 n; void main(){ float d = max(-n.z, 0.0); float a = pow(smoothstep(0.0, 0.52, d), 2.2); gl_FragColor = vec4(0.35, 0.62, 1.0, a * 0.7); }',
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  ));

  // Markers and routes
  const gold = new THREE.Color(css('--color-accent') || '#C9972B');
  const red = new THREE.Color(css('--color-primary') || '#8F1D24');
  const dotGeo = new THREE.SphereGeometry(0.013, 16, 16);

  function marker(vec, color, scale = 1) {
    const dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color }));
    dot.position.copy(vec);
    dot.scale.setScalar(scale);
    globe.add(dot);
    return dot;
  }

  const start = toVector(INDIA.lat, INDIA.lon);
  marker(start.clone().multiplyScalar(1.005), red, 2.2);

  const routes = items.map((item) => {
    const end = toVector(Number(item.dataset.lat), Number(item.dataset.lon));
    const angle = start.angleTo(end);
    const axis = new THREE.Vector3().crossVectors(start, end).normalize();
    const lift = 0.03 + angle * 0.085;
    const points = Array.from({ length: 65 }, (_, i) => {
      const t = i / 64;
      return start.clone().applyAxisAngle(axis, angle * t).multiplyScalar(1.004 + Math.sin(Math.PI * t) * lift);
    });
    const curve = new THREE.CatmullRomCurve3(points);

    const line = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 96, 0.0035, 6),
      new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.3 })
    );
    globe.add(line);
    marker(end.clone().multiplyScalar(1.005), gold);

    const parcel = marker(start, 0xffffff, 1.3); // the shipment travelling along the route
    return { item, end, curve, line, parcel, offset: Math.random() };
  });

  // Rotation needed to bring a point to the front
  function facing(vec) {
    const lat = Math.asin(vec.y / vec.length());
    return { x: lat * 0.75, y: -Math.atan2(vec.x, vec.z) };
  }

  let active = 0;
  let activeTime = 0;
  let pausedFor = 0;
  let target = { x: 0, y: 0 };

  function select(index) {
    active = index;
    activeTime = 0;
    const route = routes[index];
    // look at the middle of the route so both India and the destination are visible
    target = facing(route.curve.getPointAt(0.5));
    routes.forEach((r, i) => {
      r.item.classList.toggle('active', i === index);
      r.line.material.opacity = i === index ? 1 : 0.28;
    });
    label.textContent = route.item.textContent.trim();
  }

  select(0);
  globe.rotation.set(target.x, target.y - 1.2, 0);

  items.forEach((item, i) => {
    item.querySelector('button').addEventListener('click', () => {
      pausedFor = 0;
      select(i);
      activeTime = reduceMotion ? 0 : -3; // stay a little longer on a chosen country
    });
  });

  // Drag to spin
  let drag = null;
  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    globe.rotation.y += (e.clientX - drag.x) * 0.006;
    globe.rotation.x = THREE.MathUtils.clamp(globe.rotation.x + (e.clientY - drag.y) * 0.004, -1, 1);
    drag = { x: e.clientX, y: e.clientY };
    pausedFor = 4;
  });
  const endDrag = () => { drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  function resize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the whole globe and its arcs inside the frame on narrow screens
    camera.position.z = 4.4 / Math.min(1, camera.aspect);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  // Put an HTML label over a point of the globe; hide it when it is on the far side
  const world = new THREE.Vector3();
  function placeLabel(el, local) {
    world.copy(local).multiplyScalar(1.03).applyEuler(globe.rotation);
    const visible = world.z > 0.25;
    world.project(camera);
    const x = (world.x + 1) / 2 * stage.clientWidth;
    const y = (1 - world.y) / 2 * stage.clientHeight;
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -140%)`;
    el.style.opacity = visible ? 1 : 0;
  }

  const clock = new THREE.Clock();
  let elapsed = 0;

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;

    if (pausedFor > 0) {
      pausedFor -= dt;
    } else if (!drag) {
      if (!reduceMotion) {
        activeTime += dt;
        if (activeTime > STEP_SECONDS) select((active + 1) % routes.length);
      }
      // turn smoothly, always the short way round
      const dy = Math.atan2(Math.sin(target.y - globe.rotation.y), Math.cos(target.y - globe.rotation.y));
      const ease = reduceMotion ? 1 : Math.min(1, dt * 2);
      globe.rotation.y += dy * ease;
      globe.rotation.x += (target.x - globe.rotation.x) * ease;
    }

    routes.forEach((r, i) => {
      const t = i === active
        ? THREE.MathUtils.clamp(activeTime / (STEP_SECONDS * 0.8), 0, 1)
        : (elapsed * 0.22 + r.offset) % 1;
      r.parcel.position.copy(r.curve.getPointAt(reduceMotion ? 1 : t));
      r.parcel.scale.setScalar(i === active ? 1.8 : 0.8);
    });

    placeLabel(label, routes[active].end);
    placeLabel(homeLabel, start);
    renderer.render(scene, camera);
  }

  // Only animate while the globe is on screen
  new IntersectionObserver(([entry]) => {
    clock.getDelta();
    renderer.setAnimationLoop(entry.isIntersecting ? frame : null);
  }).observe(stage);
}

if (stage && items.length) {
  try {
    init();
  } catch (err) {
    // no WebGL: the country list below still tells the story
    console.warn('Globe could not start:', err);
    stage.hidden = true;
  }
}
